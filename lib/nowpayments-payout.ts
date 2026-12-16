/**
 * NOWPayments payouts (server only). Paths and fields follow their own library
 * (github.com/NowPaymentsIO/nowpayments-mass-payments-api-js); the 2FA "verify" step
 * follows their API documentation.
 * Env (server only, never NEXT_PUBLIC_):
 *   NOWPAYMENTS_API_KEY      same key as for deposits
 *   NOWPAYMENTS_EMAIL        NOWPayments account login
 *   NOWPAYMENTS_PASSWORD
 *   NOWPAYMENTS_2FA_SECRET   the authenticator secret, so the site can confirm a payout itself
 * NOWPayments must also allow payouts without an IP whitelist (the host has no fixed address)
 * and without an address whitelist.
 */
import { totpCode } from "./payout-rules";
import { SITE_URL } from "./site";

const api = () => (process.env.NOWPAYMENTS_API_URL?.trim() || "https://api.nowpayments.io/v1").replace(/\/+$/, "");

export const payoutKeysSet = () =>
  Boolean(process.env.NOWPAYMENTS_API_KEY && process.env.NOWPAYMENTS_EMAIL && process.env.NOWPAYMENTS_PASSWORD && process.env.NOWPAYMENTS_2FA_SECRET);

async function call(path: string, init: { body?: unknown; token?: string }): Promise<Record<string, unknown>> {
  const res = await fetch(`${api()}${path}`, {
    method: init.body === undefined ? "GET" : "POST",
    headers: {
      "x-api-key": process.env.NOWPAYMENTS_API_KEY ?? "",
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    /* "verify" answers with plain text */
  }
  if (!res.ok) throw new Error(`NOWPayments ${path.split("/")[1]}: ${String(data.message ?? data.error ?? `HTTP ${res.status}`).slice(0, 160)}`);
  return data;
}

export async function payoutToken(): Promise<string> {
  const data = await call("/auth", { body: { email: process.env.NOWPAYMENTS_EMAIL, password: process.env.NOWPAYMENTS_PASSWORD } });
  if (typeof data.token !== "string") throw new Error("NOWPayments auth: no token");
  return data.token;
}

/** Creates the payout; nothing is sent until verifyPayout succeeds. Returns the batch id. */
export async function createPayout(token: string, w: { address: string; currency: string; amount: number }): Promise<string> {
  const data = await call("/payout", {
    token,
    body: { ipn_callback_url: `${SITE_URL}/api/nowpayments/payout`, withdrawals: [w] },
  });
  const id = String(data.id ?? "");
  if (!id) throw new Error("NOWPayments payout: no id in the answer");
  return id;
}

export async function verifyPayout(token: string, batchId: string): Promise<void> {
  await call(`/payout/${encodeURIComponent(batchId)}/verify`, { token, body: { verification_code: totpCode(process.env.NOWPAYMENTS_2FA_SECRET ?? "") } });
}

export async function getPayout(token: string, batchId: string): Promise<{ status: string; hash: string; error: string }> {
  const data = await call(`/payout/${encodeURIComponent(batchId)}`, { token });
  const list = (Array.isArray(data) ? data : (data.withdrawals as unknown[])) ?? [];
  const w = (list[0] ?? {}) as { status?: string; hash?: string; error?: string };
  return { status: String(w.status ?? ""), hash: String(w.hash ?? ""), error: String(w.error ?? "") };
}
