/**
 * The admin's Telegram bot: a card for every deposit batch and every sales application, with buttons.
 * Approving a batch asks one more question first ("did you receive the cash?"), then runs the same code as the
 * website (lib/batch-approve.ts). Only a player marked is_admin whose Telegram is linked can press these buttons.
 * Callback data: adm:b:<id> ask to approve · adm:by:<id> approve · adm:r:<id> ask to reject · adm:ry:<id> reject
 *                adm:ay:<id> approve application (4%) · adm:an:<id> refuse application · adm:x cancel
 *   Withdrawals: adm:wp:<id> ask "did you send it?" · adm:wy:<id> mark paid. (Invalid requests are refused by the
 *                database when the player submits them, so there is no reject button.)
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { tg } from "@/lib/telegram";
import { sendCard } from "@/lib/admin-cards";
import { SITE_URL as SITE } from "@/lib/site";
import { approveBatchCore, decideApplicationCore, rejectBatchCore } from "@/lib/batch-approve";
import { getWithdrawal, payWithdrawalCore, withdrawalChecks, withdrawalIsClean, withdrawalPay, etb as etbOf } from "@/lib/withdrawal-admin";

const ETB_PER_UNIT = 200;
const DEFAULT_RATE_PCT = 4;
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const etbText = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;
const btn = (text: string, data: string) => ({ text, callback_data: data });
const open = (text: string) => ({ text, web_app: { url: `${SITE}/tma?next=${encodeURIComponent("/admin/batches")}` } });

/** Every admin's Telegram chat (private chat id = Telegram user id). */
async function adminChats(): Promise<number[]> {
  const { data } = await createAdminClient().from("profiles").select("telegram_user_id").eq("is_admin", true).not("telegram_user_id", "is", null);
  return ((data ?? []) as { telegram_user_id: number }[]).map((p) => Number(p.telegram_user_id));
}

/** A new batch is waiting: send each admin a card with Approve / Reject. */
export async function sendBatchCard(batchId: number): Promise<void> {
  const admin = createAdminClient();
  const { data: b } = await admin
    .from("deposit_batches")
    .select("id, reference, profiles!deposit_batches_collector_id_fkey(username), deposit_batch_lines(units, profiles(username))")
    .eq("id", batchId)
    .maybeSingle();
  if (!b) return;
  const row = b as unknown as { id: number; reference: string | null; profiles: { username: string } | null; deposit_batch_lines: { units: number; profiles: { username: string } | null }[] };
  const total = row.deposit_batch_lines.reduce((a, l) => a + Number(l.units), 0);
  const lines = row.deposit_batch_lines.slice(0, 15).map((l) => `• ${esc(l.profiles?.username ?? "?")} · ${etbText(Number(l.units))}`);
  if (row.deposit_batch_lines.length > 15) lines.push(`… and ${row.deposit_batch_lines.length - 15} more`);
  const text =
    `💵 <b>Deposit batch #${row.id} to approve</b>\n` +
    `Sales person: <b>${esc(row.profiles?.username ?? "?")}</b>\n${lines.join("\n")}\n\n` +
    `Total: <b>${etbText(total)}</b>\nApprove only after you have received this cash.`;
  for (const chat of await adminChats()) {
    await sendCard("batch", row.id, chat, text, { reply_markup: { inline_keyboard: [[btn("✅ Approve", `adm:b:${row.id}`), btn("❌ Reject", `adm:r:${row.id}`)], [open("Open in the app")]] } });
  }
}

/** A new sales application: send each admin a card with Approve (4%) / Refuse. */
export async function sendApplicationCard(userId: string): Promise<void> {
  const admin = createAdminClient();
  const { data: app } = await admin.from("collector_applications").select("id").eq("user_id", userId).eq("status", "pending").maybeSingle();
  if (!app) return;
  const { data: who } = await admin.from("profiles").select("username, phone_number").eq("id", userId).maybeSingle();
  const text = `🤝 <b>Sales person application</b>\n${esc(who?.username ?? "?")}${who?.phone_number ? ` · ${esc(who.phone_number)}` : ""}\nThey want to collect cash deposits for players.`;
  for (const chat of await adminChats()) {
    await sendCard("application", Number(app.id), chat, text, { reply_markup: { inline_keyboard: [[btn(`✅ Approve ${DEFAULT_RATE_PCT}%`, `adm:ay:${app.id}`), btn("Refuse", `adm:an:${app.id}`)]] } });
  }
}

/** A birr withdrawal request is waiting: send each admin a card with the amount to send and the checks, with one Approve button. */
export async function sendWithdrawalCard(id: number): Promise<void> {
  const w = await getWithdrawal(id);
  if (!w || w.status !== "pending") return;
  const head = `💸 <b>Withdrawal request #${w.id}</b>\n<b>${esc(w.username)}</b> asks for ${w.units} Unit${w.units === 1 ? "" : "s"} (${etbOf(w.units)}).\n`;
  if (w.method !== "telebirr") {
    const text = head + "This one is paid in USDT: open it in the app and close it with the transaction id.";
    for (const chat of await adminChats()) await sendCard("withdrawal", w.id, chat, text, { reply_markup: { inline_keyboard: [[open("Open in the app")]] } });
    return;
  }
  const text =
    head +
    `Send: <b>${withdrawalPay(w)}</b>${w.fee > 0 ? ` (after the ${w.fee} Unit fee)` : ""} to Telebirr <b>${esc(w.payoutPhone ?? "?")}</b>\n\n` +
    (withdrawalIsClean(w) ? "✅ <b>Valid request</b>: our checks passed.\n" : "⚠️ <b>Look at this before you approve:</b>\n") +
    withdrawalChecks(w).join("\n") +
    "\n\nSend the money to the number above, then press the button.";
  for (const chat of await adminChats()) {
    await sendCard("withdrawal", w.id, chat, text, { reply_markup: { inline_keyboard: [[btn("✅ Approve — money sent", `adm:wp:${w.id}`)], [open("Open in the app")]] } });
  }
}

/** Taps on the admin cards. */
export async function handleAdminCallback(cb: { id: string; from: { id: number }; data?: string; message?: { chat: { id: number }; message_id: number } }): Promise<void> {
  const answer = (text?: string) => tg("answerCallbackQuery", { callback_query_id: cb.id, ...(text ? { text, show_alert: true } : {}) }).catch(() => null);
  const edit = (text: string, keyboard?: { text: string; callback_data: string }[][]) =>
    cb.message
      ? tg("editMessageText", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text, parse_mode: "HTML", ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : { reply_markup: { inline_keyboard: [] } }) })
      : Promise.resolve(null);
  const admin = createAdminClient();
  const { data: me } = await admin.from("profiles").select("id, is_admin").eq("telegram_user_id", cb.from.id).maybeSingle();
  if (!me?.is_admin) {
    await answer("Admins only.");
    return;
  }
  const [, act, idStr] = (cb.data ?? "").split(":");
  const id = Number(idStr);
  await answer();

  if (act === "x") {
    await edit("Cancelled. Nothing was changed.");
    return;
  }
  if (act === "b" || act === "r") {
    const { data: b } = await admin.from("deposit_batches").select("status").eq("id", id).maybeSingle();
    if (!b || b.status !== "submitted") {
      await edit(`Batch #${id} was already decided.`);
      return;
    }
    const { data: lines } = await admin.from("deposit_batch_lines").select("units").eq("batch_id", id).eq("status", "pending");
    const total = ((lines ?? []) as { units: number }[]).reduce((a, l) => a + Number(l.units), 0);
    if (act === "b") await edit(`Did you receive <b>${etbText(total)}</b> in cash for batch #${id}?\nIf yes, the players are credited now.`, [[btn("✅ Yes, approve", `adm:by:${id}`), btn("Cancel", "adm:x")]]);
    else await edit(`Reject batch #${id} (${etbText(total)})? Nobody will be credited.`, [[btn("❌ Yes, reject", `adm:ry:${id}`), btn("Cancel", "adm:x")]]);
    return;
  }
  if (act === "by") {
    const r = await approveBatchCore(me.id as string, id);
    await edit(`${r.ok ? "✅" : "⚠️"} ${esc(r.message)}`);
    return;
  }
  if (act === "ry") {
    const r = await rejectBatchCore(me.id as string, id, "Cash not received");
    await edit(`${r.ok ? "❌" : "⚠️"} ${esc(r.message)}`);
    return;
  }
  if (act === "wp") {
    const w = await getWithdrawal(id);
    if (!w || w.status !== "pending") {
      await edit(`Withdrawal #${id} was already decided.`);
      return;
    }
    await edit(`Did you send <b>${withdrawalPay(w)}</b> to Telebirr <b>${esc(w.payoutPhone ?? "?")}</b> for <b>${esc(w.username)}</b>?\nIf yes, the request is closed as paid and the player is told.`, [[btn("✅ Yes, money sent", `adm:wy:${id}`), btn("Cancel", "adm:x")]]);
    return;
  }
  if (act === "wy") {
    const r = await payWithdrawalCore(me.id as string, id);
    await edit(`${r.ok ? "✅" : "⚠️"} ${esc(r.message)}`);
    return;
  }
  if (act === "ay" || act === "an") {
    const r = await decideApplicationCore(me.id as string, id, act === "ay", DEFAULT_RATE_PCT);
    await edit(`${r.ok ? (act === "ay" ? "✅" : "Refused.") : "⚠️"} ${esc(r.message)}`);
  }
}
