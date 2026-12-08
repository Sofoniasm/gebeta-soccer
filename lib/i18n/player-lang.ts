/**
 * One language for a player in the bot, the Mini App and the browser (server only).
 *  - `telegram_prefs` (by Telegram id) is what the bot and Telegram messages read;
 *  - the `gs_lang` cookie is what the website reads.
 * These helpers keep the two the same. They never break a login: errors are only logged.
 */
import { LANG_COOKIE, type Lang } from "@/lib/i18n";
import { createAdminClient } from "@/lib/supabase/admin";

/** Most players read Amharic: the bot speaks it until the player picks English. */
export const DEFAULT_BOT_LANG: Lang = "am";

const asLang = (v: unknown): Lang | null => (v === "am" || v === "en" ? v : null);

// Loaded when needed, so tests can import files that use this module without Next.js.
const cookieStore = async () => (await import("next/headers")).cookies();

/** The language saved for this Telegram chat, or null when the player never chose one. */
export async function savedLang(chatId: number): Promise<Lang | null> {
  const { data } = await createAdminClient().from("telegram_prefs").select("lang").eq("chat_id", chatId).maybeSingle();
  return asLang(data?.lang);
}

export async function saveLang(chatId: number, lang: Lang): Promise<void> {
  await createAdminClient().from("telegram_prefs").upsert({ chat_id: chatId, lang, updated_at: new Date().toISOString() }, { onConflict: "chat_id" });
}

export async function setLangCookie(lang: Lang): Promise<void> {
  (await cookieStore()).set(LANG_COOKIE, lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
}

/**
 * Called right after a login. `prefer` says which side wins when both have a choice:
 * "telegram" for a login that came through Telegram, "site" for a password login on the website.
 */
export async function syncLang(userId: string, prefer: "telegram" | "site"): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data: profile } = await admin.from("profiles").select("telegram_user_id").eq("id", userId).maybeSingle();
    if (!profile?.telegram_user_id) return;
    const chatId = Number(profile.telegram_user_id);
    const bot = await savedLang(chatId);
    const site = asLang((await cookieStore()).get(LANG_COOKIE)?.value);
    const winner = prefer === "telegram" ? (bot ?? site) : (site ?? bot);
    if (!winner) return;
    if (winner !== bot) await saveLang(chatId, winner);
    if (winner !== site) await setLangCookie(winner);
  } catch (e) {
    console.error("syncLang:", (e as Error).message);
  }
}
