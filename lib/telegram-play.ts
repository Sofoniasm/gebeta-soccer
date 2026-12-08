/**
 * The two ways into the app from a private chat with the bot (server only):
 * inside Telegram (Mini App), or in the phone's web browser already logged in.
 */
import { sendMessage } from "@/lib/telegram";
import { SITE_URL as SITE } from "@/lib/site";
import { BOT_TEXT } from "@/lib/i18n/bot";
import type { Lang } from "@/lib/i18n";

export async function sendWaysToPlay(chatId: number, lang: Lang, text: string, path?: string): Promise<void> {
  const say = BOT_TEXT[lang];
  const next = path ?? "/dashboard";
  const inTelegram = { text: say.playButton, web_app: { url: `${SITE}/tma?next=${encodeURIComponent(next)}` } };
  const send = (browser: Record<string, unknown>) =>
    sendMessage(chatId, text, { reply_markup: { inline_keyboard: [[inTelegram], [{ text: say.browserButton, ...browser }]] } });
  // Telegram signs the player in on the website. It refuses this button until the site's
  // domain is set for the bot, so then the button opens the ordinary login page.
  const res = await send({ login_url: { url: `${SITE}/api/telegram/login?next=${encodeURIComponent(next)}`, request_write_access: true } });
  if (!res.ok) await send({ url: `${SITE}/login` });
}
