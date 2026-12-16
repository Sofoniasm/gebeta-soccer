/**
 * Approving or rejecting a collector's deposit batch, and deciding a sales application.
 * One copy used by the admin website (app/admin/actions.ts) and by the admin's Telegram bot (lib/bot-admin.ts),
 * so both do exactly the same: nothing is credited until the admin approves, and every credit is a wallet_ledger row.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { ETB_PER_UNIT } from "@/lib/money";
import { pushNotifications } from "@/lib/notify";
import { closeCards } from "@/lib/admin-cards";

export type CoreResult = { ok: boolean; message: string };

const etb = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;

/** Approve a batch: credits every pending line, pays the sales person's first-deposit commission (RPC admin_approve_batch). */
export async function approveBatchCore(adminId: string, id: number): Promise<CoreResult> {
  if (!Number.isFinite(id)) return { ok: false, message: "Batch not found." };
  const admin = createAdminClient();
  const { data: pend } = await admin.from("deposit_batch_lines").select("units").eq("batch_id", id).eq("status", "pending");
  const totalUnits = ((pend ?? []) as { units: number }[]).reduce((sum, l) => sum + Number(l.units), 0);
  if (totalUnits <= 0) return { ok: false, message: "This batch has nothing to approve (already decided?)." };
  const { data, error } = await admin.rpc("admin_approve_batch", {
    p_batch_id: id,
    p_received_units: Math.round(totalUnits * 100) / 100,
    p_admin_id: adminId,
    p_reject_line_ids: null,
  });
  if (error) return { ok: false, message: error.message.includes("does not match") ? "The amount does not match the lines you are crediting. Nothing was credited." : error.message };
  // Tell each credited player what the deposit means: locked until 1.8x played and 7 days, early exit with a fee.
  try {
    const { data: holds } = await admin.from("agent_deposit_holds").select("user_id, units, required_stakes, unlock_at").eq("batch_id", id);
    const rows = ((holds ?? []) as { user_id: string; units: number; required_stakes: number; unlock_at: string }[]).map((h) => ({
      user_id: h.user_id,
      kind: "deposit",
      title: "💰 Agent deposit added",
      body: `+${Number(h.units)} Units (${etb(Number(h.units))}) were added by your agent. They can be played right away. To withdraw them, play ${Number(h.required_stakes)} Units of games and wait until ${new Date(h.unlock_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}. Before that you can withdraw early with a 6% fee.`,
      link: "/wallet",
    }));
    if (rows.length) await admin.from("notifications").insert(rows);
  } catch (e) {
    console.error("agent deposit notify:", (e as Error).message); // the batch itself is already approved
  }
  const r = data as { credited: number; skipped: number; commission_units: number };
  // A player whose line was not credited is told why (for example over the weekly deposit limit).
  try {
    const { data: skipped } = await admin.from("deposit_batch_lines").select("user_id, units, skip_reason").eq("batch_id", id).eq("status", "skipped");
    const rows = ((skipped ?? []) as { user_id: string; units: number; skip_reason: string | null }[]).map((l) => ({
      user_id: l.user_id,
      kind: "deposit",
      title: "⚠️ Your agent deposit was not added",
      body: `${etb(Number(l.units))} handed in by your sales person was not added to your wallet${l.skip_reason ? `: ${l.skip_reason.replace(/[.!?\s]+$/, "")}` : ""}. Please talk to your sales person or our support.`,
      link: "/wallet",
    }));
    if (rows.length) await admin.from("notifications").insert(rows);
  } catch (e) {
    console.error("skipped line notify:", (e as Error).message);
  }
  // Tell the sales person too (in the app and on the Telegram bot).
  try {
    const { data: b } = await admin.from("deposit_batches").select("collector_id").eq("id", id).maybeSingle();
    const comm = Number(r.commission_units);
    const heldUnits = comm - Math.floor(comm * 0.25 * 100) / 100;
    const nowEtb = Math.round((comm - heldUnits) * ETB_PER_UNIT).toLocaleString("en-US");
    const laterEtb = Math.round(heldUnits * ETB_PER_UNIT).toLocaleString("en-US");
    if (b?.collector_id) {
      await admin.from("notifications").insert({
        user_id: b.collector_id,
        kind: "commission",
        title: r.skipped > 0 ? `⚠️ Batch #${id} partly approved` : `✅ Batch #${id} approved`,
        body: `${r.credited} player${r.credited === 1 ? "" : "s"} credited${r.skipped > 0 ? `, ${r.skipped} not credited` : ""}. Your commission: ${nowEtb} ETB is in your wallet now, ${laterEtb} ETB more comes as your players play.${r.skipped > 0 ? " Open the batch to see why, and settle it with the admin." : ""}`,
        link: "/sales/collect",
      });
    }
  } catch (e) {
    console.error("collector approve notify:", (e as Error).message);
  }
  await pushNotifications();
  await closeCards("batch", id, `✅ Batch #${id} approved: ${r.credited} players credited${r.skipped ? `, ${r.skipped} skipped` : ""}.`);
  return { ok: true, message: `Batch #${id} approved: ${r.credited} players credited${r.skipped ? `, ${r.skipped} skipped (see the batch)` : ""}. Collector commission ${etb(Number(r.commission_units))}.` };
}

/** Reject a batch: nobody is credited, the sales person is told. */
export async function rejectBatchCore(adminId: string, id: number, note: string): Promise<CoreResult> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("admin_reject_batch", { p_batch_id: id, p_note: note, p_admin_id: adminId });
  if (error) return { ok: false, message: error.message };
  await closeCards("batch", id, `❌ Batch #${id} rejected. Nobody was credited.`);
  try {
    const { data: lines } = await admin.from("deposit_batch_lines").select("user_id, units").eq("batch_id", id);
    const rows = ((lines ?? []) as { user_id: string; units: number }[]).map((l) => ({
      user_id: l.user_id,
      kind: "deposit",
      title: "❌ Agent deposit not confirmed",
      body: `The admin did not receive the cash for the ${etb(Number(l.units))} your sales person submitted, so nothing was added to your wallet. Please talk to your sales person.`,
      link: "/wallet",
    }));
    if (rows.length) await admin.from("notifications").insert(rows);
  } catch (e) {
    console.error("reject player notify:", (e as Error).message);
  }
  try {
    const { data: b } = await admin.from("deposit_batches").select("collector_id").eq("id", id).maybeSingle();
    if (b?.collector_id) {
      await admin.from("notifications").insert({
        user_id: b.collector_id,
        kind: "deposit",
        title: `❌ Batch #${id} was not approved`,
        body: `The admin did not receive the money, so nobody was credited.${note ? ` Reason: ${note.replace(/[.!?\s]+$/, "")}.` : ""} Check your payment and send the batch again.`,
        link: "/sales/collect",
      });
    }
  } catch (e) {
    console.error("collector reject notify:", (e as Error).message);
  }
  await pushNotifications();
  return { ok: true, message: `Batch #${id} rejected. Nobody was credited.` };
}

/** Approve (at pct percent commission) or refuse a sales application, and tell the applicant. */
export async function decideApplicationCore(adminId: string, id: number, approve: boolean, pct: number): Promise<CoreResult> {
  if (!Number.isFinite(id)) return { ok: false, message: "Application not found." };
  if (approve && (!Number.isFinite(pct) || pct < 0 || pct > 20)) return { ok: false, message: "Commission must be between 0 and 20 (percent)." };
  const admin = createAdminClient();
  const { data: userId, error } = await admin.rpc("admin_decide_collector_application", { p_id: id, p_approve: approve, p_rate: approve ? pct / 100 : null, p_admin_id: adminId });
  if (error) return { ok: false, message: error.message.includes("admin_decide_collector_application") ? "Run the 0095 SQL first." : error.message };
  await closeCards("application", id, approve ? `✅ Sales application approved at ${pct}%.` : "❌ Sales application refused.");
  try {
    await admin.from("notifications").insert({
      user_id: String(userId),
      kind: "commission",
      title: approve ? "🤝 You are now a sales person" : "Sales person application",
      body: approve
        ? `The admin approved you at ${pct}% commission. Open the bot and send /deposit, then choose "For another player", or use Collect deposits on the website.`
        : "The admin did not approve your application this time. You can message our support on Telegram if you have questions.",
      link: "/sales/collect",
    });
    await pushNotifications();
  } catch (e) {
    console.error("application notify:", (e as Error).message);
  }
  return { ok: true, message: approve ? `Approved at ${pct}%. They can now collect deposits.` : "Application refused." };
}
