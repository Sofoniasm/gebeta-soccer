/**
 * Automatic USDT payouts (server only). The database claims a request (claim_usdt_payout, 0097)
 * before anything is sent, a request is never sent a second time, and anything unclear goes to the
 * admin as "review".
 */
import { closeCards } from "@/lib/admin-cards";
import { createPayout, getPayout, payoutKeysSet, payoutToken, verifyPayout } from "@/lib/nowpayments-payout";
import { pushNotifications } from "@/lib/notify";
import { payoutCurrency, payoutOutcome } from "@/lib/payout-rules";
import { createAdminClient } from "@/lib/supabase/admin";

interface Row {
  id: number;
  usd_amount: number;
  payout_address: string;
  payout_network: string;
  payout_state: string | null;
  payout_batch: string | null;
  payout_claimed_at: string | null;
}
const COLUMNS = "id, usd_amount, payout_address, payout_network, payout_state, payout_batch, payout_claimed_at";

async function toReview(id: number, note: string): Promise<void> {
  const admin = createAdminClient();
  await admin.from("withdrawal_requests").update({ payout_state: "review", payout_note: note.slice(0, 300) }).eq("id", id).eq("status", "pending");
  const { data: admins } = await admin.from("profiles").select("id").eq("is_admin", true);
  const rows = ((admins ?? []) as { id: string }[]).map((a) => ({
    user_id: a.id,
    kind: "admin",
    title: "⚠️ Check a USDT payout",
    body: `Withdrawal #${id}: ${note.slice(0, 200)}. Look in NOWPayments before you send or reject anything.`,
    link: "/admin/players",
  }));
  if (rows.length) await admin.from("notifications").insert(rows);
  await pushNotifications();
}

/** Right after the player asks. "sent" = on its way without the admin; anything else says why not. */
export async function sendUsdtPayout(id: number): Promise<{ result: "sent" | "manual" | "review"; reason?: string }> {
  if (!payoutKeysSet()) return { result: "manual" };
  const admin = createAdminClient();
  const { data: claim, error } = await admin.rpc("claim_usdt_payout", { p_request_id: id });
  if (error || claim !== "ok") return { result: "manual", reason: error ? undefined : String(claim) };

  try {
    const { data } = await admin.from("withdrawal_requests").select(COLUMNS).eq("id", id).single();
    const w = data as Row;
    const token = await payoutToken();
    const batch = await createPayout(token, { address: w.payout_address, currency: payoutCurrency(w.payout_network), amount: Number(w.usd_amount) });
    await admin.from("withdrawal_requests").update({ payout_batch: batch }).eq("id", id);
    await verifyPayout(token, batch);
    await admin.from("withdrawal_requests").update({ payout_state: "sent" }).eq("id", id);
    return { result: "sent" };
  } catch (e) {
    const reason = (e as Error).message;
    console.error("[payout]", id, reason);
    await toReview(id, reason);
    return { result: "review", reason };
  }
}

/** Ask NOWPayments about every unfinished payout (webhook, daily job, admin page). Never sends anything. */
export async function sweepPayouts(onlyBatch?: string): Promise<number> {
  if (!payoutKeysSet()) return 0;
  const admin = createAdminClient();
  let q = admin.from("withdrawal_requests").select(COLUMNS).eq("status", "pending").not("payout_state", "is", null);
  if (onlyBatch) q = q.eq("payout_batch", onlyBatch);
  const { data, error } = await q.limit(50);
  if (error || !data?.length) return 0;

  let token = "";
  let paid = 0;
  for (const w of data as Row[]) {
    try {
      // still "sending" after 10 minutes: the server stopped in the middle, so the admin has to look
      if (w.payout_state === "sending" && w.payout_claimed_at && Date.now() - new Date(w.payout_claimed_at).getTime() > 10 * 60_000) {
        await toReview(w.id, "sending was interrupted");
        w.payout_state = "review";
      }
      if (!w.payout_batch) continue;
      token ||= await payoutToken();
      const s = await getPayout(token, w.payout_batch);
      const outcome = payoutOutcome(s.status);
      if (outcome === "paid") {
        const { error: e } = await admin.rpc("admin_mark_usdt_paid", { p_request_id: w.id, p_txid: s.hash || `NOWPayments ${w.payout_batch}`, p_admin_id: null });
        if (e) throw new Error(e.message);
        paid++;
        await closeCards("withdrawal", w.id, `✅ Withdrawal #${w.id} was paid automatically.`);
      } else if (outcome === "failed" && w.payout_state !== "review") {
        await toReview(w.id, `NOWPayments says ${s.status}${s.error ? `: ${s.error}` : ""}`);
      }
    } catch (e) {
      console.error("[payout] check", w.id, (e as Error).message);
    }
  }
  if (paid) await pushNotifications();
  return paid;
}
