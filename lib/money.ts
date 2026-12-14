import type { Lang } from "@/lib/i18n";

/** 1 unit = 200 ETB — always. */
export const ETB_PER_UNIT = 200;

/** Default share of the pool kept by the house (30%). */
export const DEFAULT_HOUSE_CUT = 0.3;

/** Manual Telegram top-ups: 5–50,000 units (1,000–10,000,000 ETB) per transaction. */
export const MIN_DEPOSIT_UNITS = 5;
/** Smallest NOWPayments (abroad) deposit. NOWPayments refused 5 Units ($7.50) as "too small" on BTC and USDT TRC-20 (14 Dec 2026); $15 went through. */
export const MIN_CRYPTO_UNITS = 10;

/** A player always keeps at least this much in the account when withdrawing. */
export const KEEP_UNITS_ON_WITHDRAWAL = 1;
export const MAX_DEPOSIT_UNITS = 50_000;

export function unitsToEtb(units: number): number {
  const etb = Math.round(units * ETB_PER_UNIT * 100) / 100;
  return etb === 0 ? 0 : etb; // never show "-0"
}

const num = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** "5 Units" (Amharic: "5 ዩኒት") */
export function unitsLabel(units: number, lang: Lang = "en"): string {
  const u = Number(units.toFixed(2));
  return `${num(u)} ${lang === "am" ? "ዩኒት" : u === 1 ? "Unit" : "Units"}`;
}

/** "1,000 ETB" (Amharic: "1,000 ብር") */
export function etbLabel(units: number, lang: Lang = "en"): string {
  return `${num(unitsToEtb(units))} ${lang === "am" ? "ብር" : "ETB"}`;
}

/** "5 Units (1,000 ETB)" — the standard way to show money everywhere. */
export function formatUnits(units: number, lang: Lang = "en"): string {
  return `${unitsLabel(units, lang)} (${etbLabel(units, lang)})`;
}

/** Slips (one stake each) a round needs so that one winner gets `prize` ETB: own stake back + `sharePct`% of the others. */
export function slipsForPrize(prize: number, stake: number, sharePct: number): number {
  return Math.ceil((prize - stake) / ((stake * sharePct) / 100)) + 1;
}

