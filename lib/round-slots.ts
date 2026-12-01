/**
 * The old time-of-day slots (rounds made before the match markets still use them for
 * their emoji and hours), plus shared date and round-name helpers. Pure functions only.
 */
export type Slot = "late" | "morning" | "evening" | "night";

export const SLOTS: { key: Slot; label: string; am: string; from: number; to: number; emoji: string }[] = [
  // After midnight in Ethiopia: South American (Brazil) and late US games. Bet before you sleep.
  { key: "late", label: "Late night 10", am: "የሌሊት", from: 0, to: 6, emoji: "🌌" },
  { key: "morning", label: "Morning 10", am: "የጠዋት", from: 6, to: 12, emoji: "🌅" },
  { key: "evening", label: "Evening 10", am: "የከሰዓት", from: 12, to: 19, emoji: "🌇" },
  { key: "night", label: "Night 10", am: "የምሽት", from: 19, to: 24, emoji: "🌙" },
];

const EAT_OFFSET_H = 3;
/** A round has 5 to 10 matches (0048). Automatic market rounds need 8 (lib/markets.ts). */
export const MIN_ROUND_MATCHES = 5;
export const MAX_ROUND_MATCHES = 10;

export const slotInfo = (s: string | null | undefined) => SLOTS.find((x) => x.key === s) ?? null;

/** "06:00–12:00 EAT" */
export const slotHours = (s: Slot) => {
  const x = slotInfo(s)!;
  const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
  return `${hh(x.from)}–${hh(x.to)} EAT`;
};

/** Ethiopian calendar day (Gregorian date in EAT) as YYYY-MM-DD, plus `addDays`. */
export function eatDate(now = new Date(), addDays = 0): string {
  return new Date(now.getTime() + EAT_OFFSET_H * 3_600_000 + addDays * 86_400_000).toISOString().slice(0, 10);
}

/** UTC start/end of a slot on an EAT date. */
export function slotWindow(date: string, slot: Slot): { start: Date; end: Date } {
  const [y, m, d] = date.split("-").map(Number);
  const x = slotInfo(slot)!;
  return {
    start: new Date(Date.UTC(y, m - 1, d, x.from - EAT_OFFSET_H)),
    end: new Date(Date.UTC(y, m - 1, d, x.to - EAT_OFFSET_H)),
  };
}

/** Which slot an instant falls in (every hour of the day belongs to one slot). */
export function slotOf(iso: string): Slot | null {
  const h = (new Date(iso).getUTCHours() + EAT_OFFSET_H) % 24;
  return SLOTS.find((s) => h >= s.from && h < s.to)?.key ?? null;
}

/**
 * Split a round name for display: "የከሰዓት 10 · Evening · Sat 21 Nov" →
 * { main: "የከሰዓት 10", sub: "Evening · Sat 21 Nov" }. Other names stay whole.
 */
export function splitRoundName(name: string): { main: string; sub: string | null } {
  const i = name.indexOf(" · ");
  if (i > 0 && /[\u1200-\u137F]/.test(name.slice(0, i))) return { main: name.slice(0, i), sub: name.slice(i + 3) };
  return { main: name, sub: null };
}
