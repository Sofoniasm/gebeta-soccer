/**
 * Which language the bot speaks to a player it does not know yet (server and tests; no Next.js needed).
 *
 * To add a language: add its code to `Lang` (lib/i18n.ts), write its texts in BOT_TEXT (lib/i18n/bot.ts),
 * then add one row each to BY_TELEGRAM_CODE and BY_COUNTRY below. Until then everything falls back to English.
 */
import type { Lang } from "@/lib/i18n";

export const FALLBACK_LANG: Lang = "en";

/** Telegram's own language setting for the person (language_code, for example "it" or "pt-br") → bot language. */
const BY_TELEGRAM_CODE: Record<string, Lang> = { am: "am", en: "en" };

/** Country of the phone number (ISO code) → bot language, used when Telegram's language is not one we speak. */
const BY_COUNTRY: Record<string, Lang> = { ET: "am" };

/** Telegram's language wins (it is the person's own choice); then the country; then English. */
export function pickBotLang(opts: { telegramLang?: string | null; country?: string | null }): Lang {
  const code = String(opts.telegramLang ?? "").toLowerCase().split("-")[0];
  return BY_TELEGRAM_CODE[code] ?? BY_COUNTRY[String(opts.country ?? "").toUpperCase()] ?? FALLBACK_LANG;
}
