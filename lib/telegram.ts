/**
 * Telegram bot helpers (server only).
 * Env (Vercel → Settings → Environment Variables):
 *   TELEGRAM_BOT_TOKEN        from @BotFather
 *   TELEGRAM_BOT_USERNAME     e.g. GebetaSoccerBot (without @)
 *   TELEGRAM_WEBHOOK_SECRET   any long random string
 *   TELEGRAM_CHANNEL          public channel for round posts (optional, default @GebetaSoccerOfficial);
 *                             the bot must be an admin there with "Post Messages"
 */
import { channelChatId, plainKeyboard, type ChannelKeyboard } from "./channel-post";
import { postToFacebookPage } from "./facebook";
import { SITE_URL } from "./site";
import { BOT_TEXT } from "./i18n/bot";
import type { Lang } from "./i18n";

export const TELEGRAM_BOT_USERNAME = process.env.TELEGRAM_BOT_USERNAME ?? "";
/** The bot's public numeric id (the part of the token before ":"), for Telegram's login popup. */
export const telegramBotId = () => /^(\d+):/.exec(process.env.TELEGRAM_BOT_TOKEN ?? "")?.[1] ?? "";
/** Two ways to open the bot with a start token: the app link (opens Telegram straight away) and the web link (fallback). */
export function telegramStartLinks(bot: string, token: string): { app: string; web: string } {
  const b = bot.replace(/^@/, "");
  return { app: `tg://resolve?domain=${b}&start=${token}`, web: `https://t.me/${b}?start=${token}` };
}

export const telegramEnabled = () => Boolean(process.env.TELEGRAM_BOT_TOKEN && TELEGRAM_BOT_USERNAME);
/** The Mini App registered in @BotFather (t.me/<bot>/play). TELEGRAM_MINIAPP_NAME changes it; "-" means none. */
export const telegramMiniApp = () => (process.env.TELEGRAM_MINIAPP_NAME ?? "play").trim().replace(/^-$/, "") || undefined;

export async function tg(method: string, body: Record<string, unknown>) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  return (await res.json()) as { ok: boolean; description?: string; result?: unknown };
}

export function sendMessage(chatId: number, text: string, extra: Record<string, unknown> = {}) {
  return tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", ...extra });
}

/** The public channel the bot posts to, e.g. "@GebetaSoccerOfficial". */
export const telegramChannel = () => channelChatId(process.env.TELEGRAM_CHANNEL);

/** The separate English channel for abroad (dollar) players, set with TELEGRAM_CHANNEL_USD in Vercel. null = none, so dollar posts are not sent anywhere. */
export const telegramUsdChannel = (): string | null => (process.env.TELEGRAM_CHANNEL_USD?.trim() ? channelChatId(process.env.TELEGRAM_CHANNEL_USD) : null);

type Answer = { ok: boolean; description?: string; result?: unknown; loginRefused?: string };

/**
 * Post to the public channel. Returns Telegram's answer ({ ok, description }); never throws.
 * If Telegram refuses the login button, the post still goes out with ordinary links and
 * `loginRefused` says why.
 */
export async function sendChannelMessage(text: string, extra: Record<string, unknown> = {}): Promise<Answer> {
  const answer = await sendChannelMessageToTelegram(text, extra);
  // Mirror the main (Amharic) channel to the Facebook Page. Never blocks or breaks the Telegram post.
  if (answer.ok && extra.chat_id === undefined && extra.facebook !== false) {
    const fb = await postToFacebookPage(text, SITE_URL);
    if (!fb.ok && !fb.skipped) console.error("[facebook] post failed:", fb.description);
  }
  return answer;
}

async function sendChannelMessageToTelegram(text: string, extra: Record<string, unknown>): Promise<Answer> {
  const { facebook: _skip, ...telegramExtra } = extra;
  extra = telegramExtra;
  try {
    const body = { chat_id: telegramChannel(), text, parse_mode: "HTML", ...extra }; // extra.chat_id can point at another channel
    const res = await tg("sendMessage", body);
    const keyboard = extra.reply_markup as ChannelKeyboard | undefined;
    if (res.ok || !keyboard?.inline_keyboard.some((row) => row.some((b) => b.login_url))) return res;
    const plain = await tg("sendMessage", { ...body, reply_markup: plainKeyboard(keyboard) });
    if (!plain.ok) return plain;
    console.error("[channel] login button refused, sent ordinary links:", res.description);
    return { ...plain, loginRefused: res.description ?? "unknown error" };
  } catch (e) {
    return { ok: false, description: (e as Error).message };
  }
}

/** Reply keyboard with Telegram's one-tap "share my number" button. */
export const removeKeyboard = { reply_markup: { remove_keyboard: true } };

/** The two answers to "are you 18 or older?". */
export const ageKeyboard = (lang: Lang = "en") => ({
  reply_markup: {
    keyboard: [[{ text: BOT_TEXT[lang].adultButton }], [{ text: BOT_TEXT[lang].minorButton }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  },
});

export const shareContactKeyboard = (lang: Lang = "en") => ({
  reply_markup: {
    keyboard: [[{ text: BOT_TEXT[lang].sharePhoneButton, request_contact: true }]],
    resize_keyboard: true,
    one_time_keyboard: true,
  },
});

/** A picture to one chat: new bytes, or the file_id of one Telegram already has. */
export async function sendPhoto(chatId: number, photo: Uint8Array | string, caption: string): Promise<{ ok: boolean; fileId?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.set("caption", caption);
  if (typeof photo === "string") form.set("photo", photo);
  else form.set("photo", new Blob([photo as BlobPart], { type: "image/png" }), "gebetasoccer.png");
  const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form, cache: "no-store" });
  const json = (await res.json()) as { ok: boolean; result?: { photo?: { file_id: string }[] } };
  return { ok: json.ok, fileId: json.result?.photo?.at(-1)?.file_id };
}
