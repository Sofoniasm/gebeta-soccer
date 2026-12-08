/**
 * Sign-up inside the Telegram bot chat: pure helpers (the date of birth the player types).
 * The conversation itself is in lib/telegram-onboarding.ts (server only).
 */
import { dobError } from "@/lib/age";

export type DobResult = { ok: true; iso: string } | { ok: false; reason: "format" | "invalid" | "under18" };

const pad = (n: string, width: number) => n.padStart(width, "0");

/**
 * Day/month/year as people type it: 14/03/1995, 14-3-1995, 14.03.1995, also 1995-03-14.
 * Under 18 is refused. "gregorian" is the European calendar, like the website's date picker;
 * "ethiopian" (Amharic chats) is converted first. Reading a date as Ethiopian always gives a
 * younger age than reading it as European, so a mix-up can never let a child in.
 */
export function parseDob(text: string, now = new Date(), calendar: "gregorian" | "ethiopian" = "gregorian"): DobResult {
  const m = /^\s*(\d{1,4})\s*[/\-. ]\s*(\d{1,2})\s*[/\-. ]\s*(\d{1,4})\s*$/.exec(text);
  if (!m) return { ok: false, reason: "format" };
  let y: string, mo: string, d: string;
  if (m[1].length === 4) [y, mo, d] = [m[1], m[2], m[3]];
  else if (m[3].length === 4) [d, mo, y] = [m[1], m[2], m[3]];
  else return { ok: false, reason: "format" };
  if (d.length > 2) return { ok: false, reason: "format" };
  let iso = `${y}-${pad(mo, 2)}-${pad(d, 2)}`;
  if (calendar === "ethiopian") {
    const converted = ethiopianToIso(Number(y), Number(mo), Number(d));
    if (!converted) return { ok: false, reason: "invalid" };
    iso = converted;
  }
  const problem = dobError(iso, now);
  if (!problem) return { ok: true, iso };
  return { ok: false, reason: problem.includes("18 or older") ? "under18" : "invalid" };
}

/** An Ethiopian calendar date as YYYY-MM-DD (European), or null when there is no such day. */
export function ethiopianToIso(y: number, m: number, d: number): string | null {
  // 12 months of 30 days, then Pagume: 5 days, 6 in the year before a leap year.
  const last = m === 13 ? (y % 4 === 3 ? 6 : 5) : 30;
  if (m < 1 || m > 13 || d < 1 || d > last || y < 1) return null;
  const julianDay = 1724221 + 365 * (y - 1) + Math.floor(y / 4) + 30 * m + d - 31;
  return new Date((julianDay - 2440588) * 86_400_000).toISOString().slice(0, 10);
}

/** Words without any number typed during the sign-up are a question, not an answer. */
export function isSignupQuestion(text: string): boolean {
  return !/\d/.test(text);
}

/** Where to send the player to play once the account exists (only paths inside our own site). */
export function safeNextPath(p: string | null | undefined): string | null {
  return p && p.startsWith("/") && !p.startsWith("//") && p.length <= 200 ? p : null;
}
