import type { Lang } from "@/lib/i18n";

const TZ = "Africa/Addis_Ababa";

// Written out here, not taken from the phone: many phones have no Amharic date words,
// and the server and the phone must show the same text.
const AM_WEEKDAYS = ["እሑድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሐሙስ", "ዓርብ", "ቅዳሜ"];
const AM_MONTHS = ["ጃንዩወሪ", "ፌብሩወሪ", "ማርች", "ኤፕሪል", "ሜይ", "ጁን", "ጁላይ", "ኦገስት", "ሴፕቴምበር", "ኦክቶበር", "ኖቬምበር", "ዲሴምበር"];
// Short form for the small cards ("short" month).
const AM_MONTHS_SHORT = ["ጃንዩ", "ፌብሩ", "ማርች", "ኤፕሪ", "ሜይ", "ጁን", "ጁላይ", "ኦገስ", "ሴፕቴ", "ኦክቶ", "ኖቬም", "ዲሴም"];

/**
 * A date in Ethiopian time (or another zone) in the page's language. The day and the clock are
 * the same in both languages (European calendar, 24 hours); only the words change.
 */
export function formatDate(iso: string | Date, lang: Lang, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(iso);
  const zone = { timeZone: TZ, ...options };
  if (lang !== "am") return new Intl.DateTimeFormat("en-GB", zone).format(date);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone.timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const words = [
    options.weekday ? AM_WEEKDAYS[new Date(Date.UTC(n("year"), n("month") - 1, n("day"))).getUTCDay()] : "",
    options.month ? (options.month === "short" ? AM_MONTHS_SHORT : AM_MONTHS)[n("month") - 1] : "",
    options.day ? String(n("day")) : "",
    options.year ? String(n("year")) : "",
  ].filter(Boolean).join(" ");
  if (!options.hour) return words;
  const clock = `${String(n("hour")).padStart(2, "0")}:${String(n("minute")).padStart(2, "0")}`;
  return words ? `${words}፣ ${clock}` : clock;
}

/** e.g. "Sat 15 Nov, 18:00" in Ethiopian time (same on server and phone). */
export function formatKickoff(iso: string, lang: Lang = "en"): string {
  return formatDate(iso, lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
}

export function formatEtb(etb: number, lang: Lang = "en"): string {
  return `${etb.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${lang === "am" ? "ብር" : "ETB"}`;
}
