"use server";

import { getUsdRate } from "@/lib/i18n-server";
import { inPlayerMoney } from "@/lib/player-money";
import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { phoneIsBlocked } from "@/lib/countries";
import { MARKET_COOKIE } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { normalizeEthiopianPhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushNotifications } from "@/lib/notify";
import { sendWithdrawalCard } from "@/lib/bot-admin";
import { ETB_PER_UNIT, MAX_DEPOSIT_UNITS, MIN_CRYPTO_UNITS, MIN_DEPOSIT_UNITS } from "@/lib/money";
import { getSiteSettings } from "@/lib/site-settings";
import { createNowPaymentsInvoice, nowPaymentsEnabled } from "@/lib/nowpayments";
import { sendUsdtPayout } from "@/lib/usdt-payout";
import { createUsdtInvoice, cryptoEnabled as auraPayEnabled } from "@/lib/aurapay";
import { externalIdFor, usdForUnits } from "@/lib/crypto-pay";

export type FormState = { ok?: boolean; message?: string } | undefined;

export async function requestWithdrawal(_prev: FormState, formData: FormData): Promise<FormState> {
  const units = Number(formData.get("units"));
  const phone = normalizeEthiopianPhone(String(formData.get("phone") ?? ""));
  if (!Number.isFinite(units) || units < 1) return { ok: false, message: "Minimum withdrawal is 1 unit." };
  if (!phone) return { ok: false, message: "Enter a valid Telebirr phone number." };

  const supabase = await createClient();
  const early = formData.get("early") === "1"; // the early-exit form for agent deposits (6% fee)
  const { data: requestId, error } = await supabase.rpc("request_withdrawal", { p_units: units, p_phone: phone, p_early: early });
  if (error) {
    const m = error.message;
    if (m.includes("phone not verified")) return { ok: false, message: "Please confirm your phone number first." };
    if (m.includes("keep 1 unit")) return { ok: false, message: inPlayerMoney("You can withdraw everything except 1 Unit (200 ETB), which keeps your account open.", await getUsdRate()) };
    if (m.includes("insufficient")) return { ok: false, message: "You don't have enough units for that." };
    if (m.includes("early exit used recently")) return { ok: false, message: "You can withdraw early once every 7 days. Please try again later." };
    if (m.includes("played first")) {
      return { ok: false, message: early
        ? "That is more than you can take out early. The locked part and 1 Unit always stay."
        : "These Units are still locked: Units from a friend, a bonus or an agent deposit must be played first." };
    }
    if (m.includes("too many")) return { ok: false, message: "You already have 3 pending withdrawals. Please wait for them to be paid." };
    return { ok: false, message: "Could not submit. Please try again." };
  }
  // Tell every admin (site + Telegram) so the cash goes out quickly, and give the player a record.
  try {
    const { data: auth } = await supabase.auth.getUser();
    const admin = createAdminClient();
    const [{ data: p }, { data: admins }] = await Promise.all([
      admin.from("profiles").select("id, username").eq("id", auth.user?.id ?? "").single(),
      admin.from("profiles").select("id").eq("is_admin", true),
    ]);
    const etb = (units * ETB_PER_UNIT).toLocaleString("en-US");
    // The early-exit fee is taken by the database: read it back so the messages show what is really paid out.
    const { data: saved } = await admin.from("withdrawal_requests").select("fee_units").eq("id", Number(requestId)).maybeSingle();
    const fee = Number(saved?.fee_units ?? 0);
    const payEtb = Math.round((units - fee) * ETB_PER_UNIT).toLocaleString("en-US");
    const feeText = fee > 0 ? ` After the 6% early-exit fee (${fee} Unit${fee === 1 ? "" : "s"}) you receive ${payEtb} ETB.` : "";
    // Admins get the card in the Telegram bot (with Approve / Reject), so their bell entry is not pushed a second time.
    const rows: { user_id: string; kind: string; title: string; body: string; link: string; push?: boolean }[] = ((admins ?? []) as { id: string }[]).map((a) => ({
      user_id: a.id,
      kind: "admin",
      title: "💸 Withdrawal request",
      body: `${p?.username ?? "A player"} asks for ${units} Units (${etb} ETB) to Telebirr ${phone}${fee > 0 ? `: send ${payEtb} ETB (after the ${fee} Unit early-exit fee)` : ""}. Send the money, then press Approve in the Telegram bot or in Admin → Players.`,
      link: "/admin/players",
      push: false,
    }));
    if (p) {
      rows.push({
        user_id: p.id,
        kind: "withdrawal",
        title: "⏳ Withdrawal requested",
        body: `${units} Units (${etb} ETB) are on hold and will be sent to Telebirr ${phone}.${feeText} You'll get a message when it's paid.`,
        link: "/wallet",
        push: true, // every row of one insert needs the same columns: a missing one is stored as null and the whole insert fails
      });
    }
    if (rows.length) {
      const { error: noteError } = await admin.from("notifications").insert(rows);
      if (noteError) console.error("withdrawal notify insert:", noteError.message);
    }
    await pushNotifications();
    if (Number.isFinite(Number(requestId))) await sendWithdrawalCard(Number(requestId));
  } catch (e) {
    console.error("withdrawal notify:", (e as Error).message); // the request itself is already saved
  }

  revalidatePath("/wallet");
  revalidatePath("/dashboard");
  return { ok: true, message: "Withdrawal requested. The units are on hold and we'll send the money to your Telebirr soon." };
}

// ------------------------------------------------------------ send Units to a friend
export type FriendState = { ok: boolean; message?: string; name?: string; phone?: string };

const TRANSFER_ERRORS: [string, string][] = [
  ["phone not verified", "Please confirm your phone number first."],
  ["adults only", "Add your date of birth on your Profile first (18+ only)."],
  ["on a break", "You are taking a break, so you can't send Units."],
  ["minimum transfer", "The smallest amount you can send is 1 Unit (200 ETB)."],
  ["daily transfer limit", "You can send at most 25 Units (5,000 ETB) a day."],
  ["already sent", "You just sent that. Check your History before sending again."],
  ["keep 1 unit", "You can send everything except 1 Unit (200 ETB), which keeps your account open."],
  ["cannot be sent", "Bonus Units and Units you haven't played yet can't be sent."],
  ["friend cannot receive", "This player can't receive Units right now."],
  ["check the name", "Check your friend's name again."],
  ["friend not found", "No player has confirmed that phone number."],
  ["invalid phone", "Enter your friend's phone number, like 0911223344."],
];

async function transferError(message: string): Promise<FriendState> {
  const text = TRANSFER_ERRORS.find(([key]) => message.includes(key))?.[1] ?? "Could not send. Please try again.";
  return { ok: false, message: inPlayerMoney(text, await getUsdRate()) };
}

/** Step 1: whose number is this? The player confirms the name before anything moves. */
export async function findFriend(phoneInput: string): Promise<FriendState> {
  const phone = normalizeEthiopianPhone(phoneInput);
  if (!phone) return transferError("invalid phone");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_transfer_friend", { p_phone: phone });
  if (error) return transferError(error.message);
  const found = data as { status: string; username?: string };
  if (found.status === "self") return { ok: false, message: "That is your own number." };
  if (found.status === "too_many") return { ok: false, message: "You looked up too many numbers today. Try again tomorrow." };
  if (found.status !== "ok") return transferError("friend not found");
  return { ok: true, name: found.username, phone };
}

/** Step 2: move the Units. */
export async function sendUnitsToFriend(phoneInput: string, units: number): Promise<FriendState> {
  const phone = normalizeEthiopianPhone(phoneInput);
  if (!phone) return transferError("invalid phone");
  if (!Number.isFinite(units) || units < 1) return transferError("minimum transfer");
  const supabase = await createClient();
  const { error } = await supabase.rpc("send_units", { p_phone: phone, p_units: units });
  if (error) return transferError(error.message);
  await pushNotifications();
  revalidatePath("/wallet");
  revalidatePath("/dashboard");
  return { ok: true, message: "Sent. Your friend has the Units now." };
}

// ------------------------------------------------------------ crypto deposits (NOWPayments)
export type CryptoState = { ok?: boolean; message?: string; url?: string } | undefined;

/** Make a NOWPayments invoice (price in USD, player picks the coin) and return its payment link. */
export async function startCryptoDeposit(_prev: CryptoState, formData: FormData): Promise<CryptoState> {
  const units = Math.round(Number(formData.get("units")) * 2) / 2;
  // "aurapay" = USDT on TON through AuraPay Global; anything else = NOWPayments (player picks the coin).
  const viaAuraPay = String(formData.get("provider") ?? "") === "aurapay";
  if (!(viaAuraPay ? auraPayEnabled() : nowPaymentsEnabled())) return { ok: false, message: "Crypto payments are not available right now. Please message our Telegram admin." };
  const minUnits = viaAuraPay ? MIN_DEPOSIT_UNITS : MIN_CRYPTO_UNITS;
  if (!Number.isFinite(units) || units < minUnits || units > MAX_DEPOSIT_UNITS) {
    return { ok: false, message: `Choose between ${minUnits} and ${MAX_DEPOSIT_UNITS} Units.` };
  }

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id;
  if (!userId) return { ok: false, message: "Please log in again." };
  const admin = createAdminClient();

  // Check BEFORE the player pays, so a payment never gets stuck.
  const { data: me } = await admin.from("profiles").select("date_of_birth, country, phone_number").eq("id", userId).single();
  if (!me?.date_of_birth) return { ok: false, message: "Add your date of birth on your Profile first (18+ only)." };
  // Blocked countries (Admin > Site): no new deposits, by the country chosen at sign-up, the phone's country code
  // or where the player connects from. Withdrawals stay open, so nobody's money is trapped.
  {
    const blocked = (await getSiteSettings()).blocked_countries;
    const ipCountry = ((await headers()).get("x-vercel-ip-country") ?? "").toUpperCase();
    const home = String((me as { country?: string | null }).country ?? "");
    const phone = String((me as { phone_number?: string | null }).phone_number ?? "");
    if ((home && blocked.includes(home)) || (phone && !phone.startsWith("+251") && phoneIsBlocked(phone, blocked)) || (ipCountry && ipCountry !== "ET" && blocked.includes(ipCountry))) {
      return { ok: false, message: "Sorry, deposits are not available in your country. You can still withdraw your balance." };
    }
  }
  if (ageOn(me.date_of_birth as string) < 18) return { ok: false, message: "You must be 18 or older to play." };
  const [{ data: limit }, { data: used }] = await Promise.all([
    admin.rpc("effective_deposit_limit", { p_user_id: userId }),
    admin.rpc("deposits_last_7_days", { p_user_id: userId }),
  ]);
  if (limit !== null && limit !== undefined && Number(used ?? 0) + units > Number(limit)) {
    const left = Math.max(0, Number(limit) - Number(used ?? 0));
    return { ok: false, message: `This is over your weekly deposit limit. You can add ${left} more Units this week.` };
  }
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await admin.from("crypto_deposits").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "pending").gte("created_at", since);
  if ((count ?? 0) >= 3) return { ok: false, message: "You already have 3 unpaid crypto invoices. Pay one, or wait an hour." };

  const site = await getSiteSettings();
  const usd = usdForUnits(units, site.crypto_usd_per_unit);
  const { data: row, error } = await admin
    .from("crypto_deposits")
    .insert({ user_id: userId, units, usd, chain: viaAuraPay ? "TON" : "ANY", provider: viaAuraPay ? "aurapay" : "nowpayments" })
    .select("id")
    .single();
  if (error || !row) return { ok: false, message: "Could not start the payment. Did the admin run the 0042 and 0043 SQL?" };
  try {
    const note = `GebetaSoccer · ${units} Units`;
    const inv = viaAuraPay
      ? await createUsdtInvoice({ amountUsd: usd, chain: "TON", externalId: externalIdFor(row.id), note }).then((i) => ({ id: i.reference, url: i.checkoutUrl }))
      : await createNowPaymentsInvoice({ amountUsd: usd, orderId: externalIdFor(row.id), description: note });
    await admin.from("crypto_deposits").update({ reference: inv.id, checkout_url: inv.url }).eq("id", row.id);
    revalidatePath("/wallet");
    return { ok: true, url: inv.url, message: `Pay ${usd} USD in crypto to get ${units} Units.` };
  } catch (e) {
    await admin.from("crypto_deposits").update({ status: "failed", note: (e as Error).message.slice(0, 300) }).eq("id", row.id);
    console.error(`[${viaAuraPay ? "aurapay" : "nowpayments"}] invoice failed:`, (e as Error).message);
    return { ok: false, message: "The crypto payment service did not answer. Please try again in a minute." };
  }
}

function ageOn(dob: string, now = new Date()): number {
  const d = new Date(`${dob.slice(0, 10)}T00:00:00Z`);
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

// ------------------------------------------------------------ market (Ethiopia / abroad)
/** Choose where you play from, before adding money: "ETB" (Ethiopia, birr) or "USD" (abroad, crypto). */
export async function chooseMarket(market: "ETB" | "USD"): Promise<FormState> {
  if (market !== "ETB" && market !== "USD") return { ok: false, message: "Unknown choice." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_market", { p_market: market });
  if (error) {
    if (error.message.includes("before you add money")) return { ok: false, message: "You can only switch before you add money or play. Please ask our Telegram admin." };
    if (error.message.includes("set_my_market")) return { ok: false, message: "This is not switched on yet. Please try again later." };
    return { ok: false, message: "Could not save. Please try again." };
  }
  const jar = await cookies();
  if (market === "USD") jar.set(MARKET_COOKIE, "USD", { path: "/", maxAge: 31536000, sameSite: "lax" });
  else jar.delete(MARKET_COOKIE);
  revalidatePath("/", "layout");
  return { ok: true, message: market === "USD" ? "Saved. You now play in dollars and pay with crypto." : "Saved. You now play in birr." };
}

// ------------------------------------------------------------ USDT withdrawals (abroad players)
/**
 * Ask for a USDT payout. The Units leave the balance now. Inside the limits it is sent at once through
 * NOWPayments (lib/usdt-payout.ts); otherwise the admin sends it by hand and records the transaction id.
 */
export async function requestUsdtWithdrawal(_prev: FormState, formData: FormData): Promise<FormState> {
  const units = Number(formData.get("units"));
  const address = String(formData.get("address") ?? "").trim();
  const network = String(formData.get("network") ?? "");
  if (!Number.isFinite(units) || units < 3) return { ok: false, message: "Minimum USDT withdrawal is 3 Units." };
  if (!address) return { ok: false, message: "Enter your USDT address." };

  const supabase = await createClient();
  const { data: requestId, error } = await supabase.rpc("request_usdt_withdrawal", { p_units: units, p_address: address, p_network: network });
  if (error) {
    const m = error.message;
    if (m.includes("phone not verified")) return { ok: false, message: "Please confirm your phone number first." };
    if (m.includes("outside Ethiopia")) return { ok: false, message: "USDT withdrawals are for players who chose the outside-Ethiopia market." };
    if (m.includes("invalid TRC20")) return { ok: false, message: "That is not a valid TRC-20 address. It starts with T and has 34 characters." };
    if (m.includes("invalid TON")) return { ok: false, message: "That is not a valid TON address. It starts with EQ or UQ." };
    if (m.includes("unknown network")) return { ok: false, message: "Choose a network." };
    if (m.includes("keep 1 unit")) return { ok: false, message: "1 Unit always stays in your account to keep it open." };
    if (m.includes("insufficient")) return { ok: false, message: "You don't have enough Units for that." };
    if (m.includes("played first")) return { ok: false, message: "Units sent by a friend must be played before they can be withdrawn." };
    if (m.includes("too many")) return { ok: false, message: "You already have 3 pending withdrawals. Please wait for them to be paid." };
    if (m.includes("request_usdt_withdrawal")) return { ok: false, message: "This is not switched on yet. Please try again later." };
    return { ok: false, message: "Could not submit. Please try again." };
  }
  let auto: Awaited<ReturnType<typeof sendUsdtPayout>> = { result: "manual" };
  try {
    auto = await sendUsdtPayout(Number(requestId));
  } catch (e) {
    console.error("usdt auto payout:", (e as Error).message); // the request waits for the admin
  }
  try {
    const { data: auth } = await supabase.auth.getUser();
    const admin = createAdminClient();
    const [{ data: p }, { data: admins }] = await Promise.all([
      admin.from("profiles").select("id, username").eq("id", auth.user?.id ?? "").single(),
      admin.from("profiles").select("id").eq("is_admin", true),
    ]);
    const rows = ((admins ?? []) as { id: string }[]).map((a) => ({
      user_id: a.id,
      kind: "admin",
      title: auto.result === "sent" ? "💸 USDT sent automatically" : "💸 USDT withdrawal request",
      body:
        auto.result === "sent"
          ? `${p?.username ?? "A player"} withdrew ${units} Units in USDT (${network}). Nothing to do.`
          : auto.result === "review"
            ? `${p?.username ?? "A player"} asks for ${units} Units in USDT (${network}). Automatic sending failed: check NOWPayments first.`
            : `${p?.username ?? "A player"} asks for ${units} Units in USDT (${network}).${auto.reason ? ` Not automatic: ${auto.reason}.` : ""} Send it, then enter the transaction id in Admin → Players.`,
      link: "/admin/players",
    }));
    if (p) {
      rows.push({ user_id: p.id, kind: "withdrawal", title: "⏳ Withdrawal requested", body: `${units} Units are on hold and will be sent to your ${network} address in USDT. You'll get a message when it's paid.`, link: "/wallet" });
    }
    if (rows.length) await admin.from("notifications").insert(rows);
    await pushNotifications();
  } catch (e) {
    console.error("usdt withdrawal notify:", (e as Error).message); // the request itself is already saved
  }
  revalidatePath("/wallet");
  revalidatePath("/dashboard");
  return {
    ok: true,
    message: auto.result === "sent" ? "Your USDT is being sent to your address. We message you when it arrives." : "Withdrawal requested. We send the USDT to your address and message you when it is paid.",
  };
}
