/**
 * Birr (Telebirr) withdrawal requests, as the admin handles them in the Telegram bot (lib/bot-admin.ts).
 * Invalid requests are refused by the database when the player submits them (locked Units, unconfirmed phone,
 * too many waiting...), so the admin only ever approves here: after sending the money. The player's "paid"
 * message comes from the withdrawal_requests trigger.
 */
import { closeCards } from "@/lib/admin-cards";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushNotifications } from "@/lib/notify";

const ETB_PER_UNIT = 200;
export const etb = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;
const units2 = (n: number) => String(Math.round(n * 100) / 100);

export interface WithdrawalInfo {
  id: number;
  userId: string;
  username: string;
  profilePhone: string | null;
  phoneVerified: boolean;
  status: string;
  method: string;
  units: number;
  fee: number;
  net: number;
  payoutPhone: string | null;
  pendingCount: number;
}

export async function getWithdrawal(id: number): Promise<WithdrawalInfo | null> {
  const admin = createAdminClient();
  const { data: w } = await admin
    .from("withdrawal_requests")
    .select("id, user_id, units, fee_units, payout_phone, status, method, profiles(username, phone_number, phone_verified_at)")
    .eq("id", id)
    .maybeSingle();
  if (!w) return null;
  const row = w as unknown as {
    id: number; user_id: string; units: number; fee_units: number | null; payout_phone: string | null; status: string; method: string | null;
    profiles: { username: string; phone_number: string | null; phone_verified_at: string | null } | null;
  };
  const { count } = await admin.from("withdrawal_requests").select("id", { count: "exact", head: true }).eq("user_id", row.user_id).eq("status", "pending");
  const units = Number(row.units);
  const fee = Number(row.fee_units ?? 0);
  return {
    id: row.id,
    userId: row.user_id,
    username: row.profiles?.username ?? "?",
    profilePhone: row.profiles?.phone_number ?? null,
    phoneVerified: Boolean(row.profiles?.phone_verified_at),
    status: row.status,
    method: row.method ?? "telebirr",
    units,
    fee,
    net: Math.round((units - fee) * 100) / 100,
    payoutPhone: row.payout_phone,
    pendingCount: count ?? 0,
  };
}

/** What the admin sees on the card: who, how much to send, and the checks that say whether it looks right. */
export function withdrawalChecks(w: WithdrawalInfo): string[] {
  const lines: string[] = [];
  lines.push(w.phoneVerified ? "✅ The player's phone is confirmed." : "⚠️ The player's phone is NOT confirmed.");
  if (w.profilePhone && w.payoutPhone) {
    lines.push(w.profilePhone === w.payoutPhone ? "✅ The payout number is the player's own number." : `⚠️ The payout number is not the player's registered number (${w.profilePhone}).`);
  }
  if (w.fee > 0) lines.push(`ℹ️ Early exit of agent-deposit Units: 6% fee (${units2(w.fee)} Unit) already taken.`);
  if (w.pendingCount > 1) lines.push(`⚠️ ${w.pendingCount} requests from this player are waiting.`);
  return lines;
}

/** True when none of the checks found anything to look at twice. */
export const withdrawalIsClean = (w: WithdrawalInfo) => w.phoneVerified && (!w.profilePhone || !w.payoutPhone || w.profilePhone === w.payoutPhone) && w.pendingCount <= 1;

export const withdrawalPay = (w: WithdrawalInfo) => etb(w.net);

/** Send the money first, then call this: marks the request paid; the player gets the "paid" message. */
export async function payWithdrawalCore(adminId: string, id: number): Promise<{ ok: boolean; message: string }> {
  const w = await getWithdrawal(id);
  if (!w) return { ok: false, message: `Withdrawal #${id} was not found.` };
  if (w.status !== "pending") return { ok: false, message: `Withdrawal #${id} was already decided (${w.status}).` };
  if (w.method !== "telebirr") return { ok: false, message: `Withdrawal #${id} is a USDT request: close it on the website with the transaction id.` };
  const { error } = await createAdminClient().rpc("admin_mark_withdrawal_paid", { p_request_id: id, p_note: null, p_admin_id: adminId });
  if (error) return { ok: false, message: error.message };
  await pushNotifications();
  await closeCards("withdrawal", id, `✅ Withdrawal #${id} is paid: ${withdrawalPay(w)} to ${w.payoutPhone ?? "the player"}.`);
  return { ok: true, message: `Withdrawal #${id} is paid: ${withdrawalPay(w)} to ${w.payoutPhone ?? "the player"}. ${w.username} was told.` };
}
