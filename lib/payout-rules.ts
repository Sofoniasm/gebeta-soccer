/**
 * Automatic USDT payouts: the pure parts, so they can be unit-tested.
 * Network calls live in lib/nowpayments-payout.ts.
 */
import { createHmac } from "node:crypto";

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** The 6-digit code an authenticator app would show (RFC 6238: SHA-1, 30 seconds). */
export function totpCode(secret: string, now = Date.now()): string {
  let bits = "";
  for (const ch of secret.toUpperCase().replace(/[\s=-]/g, "")) {
    const n = BASE32.indexOf(ch);
    if (n < 0) throw new Error("the 2FA secret is not valid");
    bits += n.toString(2).padStart(5, "0");
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  if (!key.length) throw new Error("the 2FA secret is not valid");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000)));
  const h = createHmac("sha1", key).update(counter).digest();
  const at = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** NOWPayments coin code for our two networks. */
export const payoutCurrency = (network: string) => (network === "TON" ? "usdtton" : "usdttrc20");

/**
 * What a payout status means for our request. Only "finished" counts as paid; "failed" and
 * "rejected" go to the admin (never refunded by itself); everything else is still on its way.
 */
export function payoutOutcome(status: unknown): "paid" | "failed" | "wait" {
  const s = String(status ?? "").toLowerCase();
  if (s === "finished") return "paid";
  if (s === "failed" || s === "rejected") return "failed";
  return "wait";
}
