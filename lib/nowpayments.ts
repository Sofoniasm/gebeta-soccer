/**
 * NOWPayments API (server only). Docs: https://documenter.getpostman.com/view/7907941/2s93JusNJt
 * Env (Vercel → Settings → Environment Variables):
 *   NOWPAYMENTS_API_KEY      Dashboard → Settings → Payments → API keys
 *   NOWPAYMENTS_IPN_SECRET   Dashboard → Settings → Payments → Instant payment notifications (shown once)
 *   NOWPAYMENTS_API_URL      optional, default https://api.nowpayments.io/v1 (their sandbox has its own URL)
 * The IPN (webhook) address is sent with every invoice: <site>/api/nowpayments/ipn
 */
import { SITE_URL } from "./site";

const api = () => (process.env.NOWPAYMENTS_API_URL?.trim() || "https://api.nowpayments.io/v1").replace(/\/+$/, "");

export const nowPaymentsEnabled = () => Boolean(process.env.NOWPAYMENTS_API_KEY && process.env.NOWPAYMENTS_IPN_SECRET);

/**
 * The coin the invoice page starts on. NOWPayments starts on BTC when nothing is set, and Bitcoin's minimum payment is
 * above a 5-Unit purchase ("amountTo is too small", seen 14 Dec 2026). USDT on TRON has a tiny minimum and cheap fees.
 * NOWPAYMENTS_DEFAULT_COIN overrides it (NOWPayments coin code, lower case); set it to "none" to leave the choice to the page.
 * The player can still pick another coin on the page.
 */
export function defaultPayCoin(): string | null {
  const v = (process.env.NOWPAYMENTS_DEFAULT_COIN ?? "usdttrc20").trim().toLowerCase();
  return !v || v === "none" ? null : v;
}

/** Create a hosted invoice in USD; the player picks the coin (USDT, TON, BTC…) on NOWPayments' page and pays the fees. */
export async function createNowPaymentsInvoice(opts: { amountUsd: number; orderId: string; description: string }): Promise<{ id: string; url: string }> {
  const key = process.env.NOWPAYMENTS_API_KEY;
  if (!key) throw new Error("NOWPAYMENTS_API_KEY is not set");
  const body = {
    price_amount: opts.amountUsd,
    price_currency: "usd",
    order_id: opts.orderId,
    order_description: opts.description,
    ipn_callback_url: `${SITE_URL}/api/nowpayments/ipn`,
    success_url: `${SITE_URL}/wallet?crypto=paid`,
    cancel_url: `${SITE_URL}/wallet`,
    is_fixed_rate: true,
    // Off by default: with this on, our NOWPayments account (custody) answers "currency is currently unavailable"
    // for every coin (tested 13 Dec 2026). Without it NOWPayments takes its small fee from the payment instead.
    // Set NOWPAYMENTS_FEE_PAID_BY_USER=1 to switch it back on once NOWPayments supports it for the account.
    is_fee_paid_by_user: process.env.NOWPAYMENTS_FEE_PAID_BY_USER === "1",
  };
  const send = (extra: Record<string, unknown>) =>
    fetch(`${api()}/invoice`, {
      method: "POST",
      headers: { "x-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, ...extra }),
      cache: "no-store",
    });
  const coin = defaultPayCoin();
  let res = await send(coin ? { pay_currency: coin } : {});
  // If NOWPayments does not accept the preselected coin, a plain invoice is still better than no invoice.
  if (!res.ok && coin) res = await send({});
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(data.message ?? data.error ?? `NOWPayments HTTP ${res.status}`));
  const id = String(data.id ?? "");
  const url = String(data.invoice_url ?? "");
  if (!id || !url.startsWith("https://")) throw new Error("NOWPayments sent an unexpected answer");
  return { id, url };
}
