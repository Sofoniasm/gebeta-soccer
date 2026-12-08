/**
 * Which door a visitor came through, as one short word. Pure.
 * A link can say it itself (?from=tiktok, or utm_source=…); otherwise the site that sent them.
 */
const KNOWN: [RegExp, string][] = [
  [/tiktok/, "tiktok"],
  [/telegram|(^|\.)t\.me$|^tg$/, "telegram"],
  [/facebook|(^|\.)fb\.|^fb$/, "facebook"],
  [/instagram|^ig$/, "instagram"],
  [/youtube|youtu\.be/, "youtube"],
  [/google/, "google"],
  [/bing|duckduckgo|yahoo|yandex/, "search"],
  [/(^|\.)t\.co$|twitter|(^|\.)x\.com$/, "x"],
  [/whatsapp|(^|\.)wa\.me$/, "whatsapp"],
];

export function cameFrom(search: string, referrer: string, ownHost: string): string {
  const q = new URLSearchParams(search);
  const tag = (q.get("from") ?? q.get("utm_source") ?? "").trim().toLowerCase();
  let host = "";
  try {
    host = referrer ? new URL(referrer).hostname.toLowerCase() : "";
  } catch {
    host = "";
  }
  const said = tag || (host && host !== ownHost.toLowerCase() ? host : "");
  if (!said) return "direct";
  const known = KNOWN.find(([re]) => re.test(said));
  if (known) return known[1];
  return said.replace(/^www\./, "").replace(/[^a-z0-9._-]/g, "").slice(0, 40) || "direct";
}
