/**
 * Telegram bot webhook — phone verification.
 *  1. Player taps "Verify with Telegram" → opens t.me/<bot>?start=<token>
 *  2. Bot asks them to share their number (one-tap button)
 *  3. Telegram sends us the contact. We accept it only if it is the
 *     sender's OWN number (contact.user_id === from.id) and it matches
 *     the phone on their GebetaSoccer account.
 */
import { recordBotVisit } from "@/lib/visits";
import { handleAppLoginCallback, handleAppLoginShort, handleAppLoginStart } from "@/lib/telegram-app-login-server";
import { parseAppLoginStart, parseLoginCommand } from "@/lib/telegram-app-login";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeEthiopianPhone, normalizeTelegramContactPhone } from "@/lib/phone";
import { markPhoneVerified } from "@/lib/verification";
import { confirmUnconfirmedAccount, createTelegramAccount } from "@/lib/telegram-account";
import { removeKeyboard, sendMessage, shareContactKeyboard } from "@/lib/telegram";
import { getBotLang, handleBotCommand } from "@/lib/bot-commands";
import { handleCollectCallback, handleCollectText } from "@/lib/bot-collect";
import { handleAdminCallback } from "@/lib/bot-admin";
import { askAssistant } from "@/lib/assistant";
import { getSiteSettings } from "@/lib/site-settings";
import { countryForPhone, phoneIsBlocked } from "@/lib/countries";
import { pickBotLang } from "@/lib/i18n/languages";
import { finishOnboarding, handleOnboardingText, onboardingStep, startOnboarding, repeatOnboardingQuestion } from "@/lib/telegram-onboarding";

export const dynamic = "force-dynamic";

import { SITE_URL as SITE } from "@/lib/site";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { saveLang, savedLang } from "@/lib/i18n/player-lang";
import { sendWaysToPlay } from "@/lib/telegram-play";
import { handlePicture } from "@/lib/receipts";
import type { Lang } from "@/lib/i18n";

interface TgUser { id: number; first_name?: string; last_name?: string; username?: string }
interface TgMessage {
  chat: { id: number; type: string };
  from?: TgUser;
  text?: string;
  contact?: { phone_number: string; user_id?: number };
  message_id: number;
  caption?: string;
  media_group_id?: string;
  photo?: { file_unique_id: string }[];
  document?: { file_unique_id: string; mime_type?: string };
}

/** Inline button that opens the Mini App inside Telegram (on a page, when given). */
const playButton = (lang: Lang, path?: string, text = BOT_TEXT[lang].playButton) => ({
  reply_markup: { inline_keyboard: [[{ text, web_app: { url: path ? `${SITE}/tma?next=${encodeURIComponent(path)}` : `${SITE}/tma` } }]] },
});
const mask = (p: string) => p.replace(/^(\+2519?\d{2})\d{4}(\d{2})$/, "$1••••$2");

export async function POST(req: NextRequest) {
  // Only Telegram (which knows the secret) may call this.
  // If the secret is missing on the server, refuse everything (never "undefined === undefined").
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update = (await req.json().catch(() => ({}))) as {
    message?: TgMessage;
    callback_query?: { id: string; from: { id: number }; data?: string; message?: { chat: { id: number }; message_id: number } };
  };
  // A tap on one of the three numbers of "Log in with the Telegram app".
  if (update.callback_query) {
    try {
      if ((update.callback_query.data ?? "").startsWith("sc:")) await handleCollectCallback(update.callback_query);
      else if ((update.callback_query.data ?? "").startsWith("adm:")) await handleAdminCallback(update.callback_query);
      else await handleAppLoginCallback(update.callback_query);
    } catch (e) {
      console.error("telegram app-login callback:", (e as Error).message);
    }
    return NextResponse.json({ ok: true });
  }
  const msg = update.message;
  if (!msg || msg.chat.type !== "private") return NextResponse.json({ ok: true });

  const admin = createAdminClient();
  const chatId = msg.chat.id;
  // Logging the visit and reading the chat's language do not depend on each other: start both now.
  const langP = getBotLang(chatId);
  langP.catch(() => {}); // a failure is reported where the language is used
  await recordBotVisit(chatId);

  try {
    // ---- "/login 123456": the fallback of "Open Telegram app to log in"
    const loginShort = parseLoginCommand(msg.text);
    if (loginShort && msg.from) {
      await handleAppLoginShort(chatId, msg.from.id, loginShort);
      return NextResponse.json({ ok: true });
    }

    // ---- /help, /balance, /rounds, /settings, /english, /amharic
    if (msg.text?.startsWith("/") && !msg.text.startsWith("/start")) {
      const handled = await handleBotCommand(chatId, msg.from?.id, msg.text);
      if (!handled) await sendMessage(chatId, BOT_TEXT[await langP].unknownCommand);
      // A language change in the middle of a sign-up: ask the waiting question again.
      if (/^\/(amharic|english)\b/i.test(msg.text)) await repeatOnboardingQuestion(chatId);
      return NextResponse.json({ ok: true });
    }

    const lang = await langP;
    const say = BOT_TEXT[lang];
    const shareKeyboard = shareContactKeyboard(lang);

    // ---- /start <token>
    if (msg.text?.startsWith("/start")) {
      const token = msg.text.split(" ")[1]?.trim();
      // "Open Telegram app to log in" on the website: ask for the number shown there.
      const appLoginToken = parseAppLoginStart(token);
      if (appLoginToken && msg.from) {
        await handleAppLoginStart(chatId, msg.from.id, appLoginToken);
        return NextResponse.json({ ok: true });
      }
      const ch = token?.match(/^c_(GC-[A-Z0-9]{6})$/);
      const roundLink = token?.match(/^r_(\d{1,9})$/);
      // Not a verification link: a new Telegram user is signed up right here in the chat (age, then phone).
      if (msg.from && (!token || token === "play" || ch || roundLink)) {
        const { data: known } = await admin.from("profiles").select("id, phone_verified_at").eq("telegram_user_id", msg.from.id).maybeSingle();
        if (!known?.phone_verified_at) {
          await startOnboarding(chatId, ch ? `/challenges/${ch[1]}` : roundLink ? `/dashboard?round=${roundLink[1]}&new=1#slip` : null);
          return NextResponse.json({ ok: true });
        }
      }
      if (ch) {
        await sendMessage(chatId, say.challenged, playButton(lang, `/challenges/${ch[1]}`, say.openChallengeButton(ch[1])));
        return NextResponse.json({ ok: true });
      }
      const round = token?.match(/^r_(\d{1,9})$/);
      if (round) {
        await sendMessage(chatId, say.readyRound, playButton(lang, `/dashboard?round=${round[1]}&new=1#slip`, say.playRoundButton));
        return NextResponse.json({ ok: true });
      }
      if (!token || token === "play") {
        // "play" = the "Play in Telegram" button on channel posts
        await sendMessage(chatId, say.welcome, playButton(lang));
        return NextResponse.json({ ok: true });
      }
      const { data: row } = await admin
        .from("phone_verifications")
        .select("id, expires_at, verified_at")
        .eq("token", token)
        .eq("method", "telegram")
        .maybeSingle();
      if (!row || row.verified_at || new Date(row.expires_at).getTime() < Date.now()) {
        await sendMessage(chatId, say.linkExpired);
        return NextResponse.json({ ok: true });
      }
      await admin.from("phone_verifications").update({ telegram_chat_id: chatId }).eq("id", row.id);
      await sendMessage(chatId, say.confirmShare, shareKeyboard);
      return NextResponse.json({ ok: true });
    }

    // ---- text typed while a sales person is adding a player or sending a batch
    if (msg.text && !msg.text.startsWith("/") && !msg.contact && (await handleCollectText(chatId, msg.from?.id, msg.text))) {
      return NextResponse.json({ ok: true });
    }

    // ---- text typed during the sign-up (date of birth)
    if (msg.text && !msg.text.startsWith("/") && !msg.contact && (await handleOnboardingText(chatId, msg.text))) {
      return NextResponse.json({ ok: true });
    }

    // ---- any other text: the help assistant answers
    if (msg.text && !msg.text.startsWith("/") && !msg.contact) {
      const { data: linked } = msg.from
        ? await admin.from("profiles").select("id").eq("telegram_user_id", msg.from.id).maybeSingle()
        : { data: null };
      const { reply, handedOff } = await askAssistant({
        question: msg.text,
        userId: linked?.id ?? null,
        chatId,
        channel: "telegram",
        lang,
        telegram: msg.from ?? null,
      });
      const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      await sendMessage(chatId, (handedOff ? "🆘 " : "") + esc(reply));
      await repeatOnboardingQuestion(chatId, true); // still signing up: bring them back to the question
      return NextResponse.json({ ok: true });
    }

    // ---- a picture: a payment receipt or a screenshot, passed privately to the admins
    if ((msg.photo || msg.document) && msg.from) {
      await handlePicture(chatId, msg.from, msg, lang);
      await repeatOnboardingQuestion(chatId, true); // still signing up: bring them back to the question
      return NextResponse.json({ ok: true });
    }

    // ---- shared contact
    if (msg.contact) {
      if (!msg.from || msg.contact.user_id !== msg.from.id) {
        await sendMessage(chatId, say.shareOwn, shareKeyboard);
        return NextResponse.json({ ok: true });
      }
      const { data: pending } = await admin
        .from("phone_verifications")
        .select("id, user_id, expires_at")
        .eq("telegram_chat_id", chatId)
        .eq("method", "telegram")
        .is("verified_at", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!pending || new Date(pending.expires_at).getTime() < Date.now()) {
        // Shared from the Mini App ("Continue with my Telegram number") or after "Log in with Telegram".
        // Telegram vouches that this is the sender's OWN number, so no password is needed:
        //  - a confirmed account with this number: link this Telegram to it;
        //  - an account never confirmed: its real owner takes it over (old password wiped);
        //  - no account: create one (confirmed phone, no password). Date of birth is asked in the app.
        const stage = await onboardingStep(chatId); // "dob" = the chat is still waiting for the date of birth
        const ob = await finishOnboarding(chatId); // age typed in the chat, and where to send them to play
        const shared = normalizeTelegramContactPhone(msg.contact.phone_number);
        // A number from outside Ethiopia is an abroad player: English, dollars and crypto (the website sign-up does the same).
        const abroadCountry = shared && !shared.startsWith("+251") ? countryForPhone(shared) : null;
        // Which language this player gets: Telegram's own language first, then the country, then English (lib/i18n/languages.ts).
        const abroadLang: Lang = pickBotLang({ telegramLang: (msg.from as { language_code?: string }).language_code, country: abroadCountry });
        if (abroadCountry) await saveLang(chatId, abroadLang);
        if (!shared) {
          await sendMessage(chatId, say.notEthiopian, removeKeyboard);
          return NextResponse.json({ ok: true });
        }
        // Keep this chat's language for the app and the browser too.
        if (!(await savedLang(chatId))) await saveLang(chatId, lang);
        const { data: owner } = await admin.from("profiles").select("id, username, telegram_user_id, phone_verified_at").eq("phone_number", shared).maybeSingle();
        const { data: other } = await admin.from("profiles").select("id").eq("telegram_user_id", msg.from.id).maybeSingle();
        if (owner?.telegram_user_id && Number(owner.telegram_user_id) !== msg.from.id) {
          await sendMessage(chatId, say.numberOnOtherTelegram, removeKeyboard);
        } else if (other && other.id !== owner?.id) {
          await sendMessage(chatId, say.telegramTaken, removeKeyboard);
        } else if (!owner && !shared.startsWith("+251") && (!abroadCountry || phoneIsBlocked(shared, (await getSiteSettings()).blocked_countries))) {
          // A number from a country we do not offer, or a blocked one (same list and rule as the website sign-up).
          await saveLang(chatId, abroadLang);
          await sendMessage(chatId, abroadCountry ? BOT_TEXT[abroadLang].notAvailableHere : BOT_TEXT[abroadLang].notEthiopian, removeKeyboard);
        } else if (!owner && stage === "dob") {
          // The number arrived before the age (for example from the Mini App button). Ask the age HERE, once,
          // instead of making the account without it and asking again in the app.
          await sendMessage(chatId, say.oneMoreThing, removeKeyboard);
          await startOnboarding(chatId, ob?.next_path ?? null);
        } else if (!owner) {
          const created = await createTelegramAccount(msg.from, shared, ob?.dob ?? undefined, abroadCountry ?? undefined);
          if (created.ok) {
            const sayNew = abroadCountry ? BOT_TEXT[abroadLang] : say;
            await sendMessage(chatId, sayNew.accountReady(created.username, Boolean(ob?.dob)), { ...removeKeyboard });
            await sendWaysToPlay(chatId, abroadCountry ? abroadLang : lang, sayNew.tapToPlay, ob?.next_path ?? undefined);
            const s = await getSiteSettings();
            await sendMessage(chatId, abroadCountry ? BOT_TEXT[abroadLang].needUnitsAbroad(s.telegram_support) : say.needUnits(s.telegram_support, s.deposit_telebirr, s.deposit_cbe, s.deposit_name), { disable_web_page_preview: true });
          } else {
            await sendMessage(chatId, say.createFailed, removeKeyboard);
          }
        } else if (!owner.phone_verified_at) {
          await confirmUnconfirmedAccount(owner.id, msg.from.id);
          await sendMessage(chatId, say.phoneTakenOver(String(owner.username)), { ...removeKeyboard });
          await sendWaysToPlay(chatId, lang, say.tapToPlay);
        } else {
          if (!owner.telegram_user_id) await admin.from("profiles").update({ telegram_user_id: msg.from.id }).eq("id", owner.id);
          await sendMessage(chatId, say.linkedTo(String(owner.username)), { ...removeKeyboard });
          await sendWaysToPlay(chatId, lang, say.tapToPlay);
        }
        return NextResponse.json({ ok: true });
      }

      const shared = normalizeTelegramContactPhone(msg.contact.phone_number); // abroad players confirm their own number the same way
      const { data: profile } = await admin.from("profiles").select("phone_number, username").eq("id", pending.user_id).single();
      // An abroad player gets the language picked for them (Telegram's own setting, then the number's country, then English).
      const verifyCountry = profile?.phone_number && !String(profile.phone_number).startsWith("+251") ? countryForPhone(String(profile.phone_number)) : null;
      const verifyLang: Lang = verifyCountry ? pickBotLang({ telegramLang: (msg.from as { language_code?: string }).language_code, country: verifyCountry }) : lang;
      if (verifyCountry) await saveLang(chatId, verifyLang);
      const sayV = BOT_TEXT[verifyLang];
      if (!shared || !profile || shared !== profile.phone_number) {
        await sendMessage(chatId, sayV.numberMismatch(shared ? mask(shared) : "", profile?.phone_number ? mask(profile.phone_number) : ""), removeKeyboard);
        return NextResponse.json({ ok: true });
      }

      // One Telegram account per player
      const { data: other } = await admin.from("profiles").select("id").eq("telegram_user_id", msg.from.id).neq("id", pending.user_id).maybeSingle();
      if (other) {
        await sendMessage(chatId, sayV.telegramTaken, removeKeyboard);
        return NextResponse.json({ ok: true });
      }

      await admin.from("phone_verifications").update({ verified_at: new Date().toISOString() }).eq("id", pending.id);
      await markPhoneVerified(pending.user_id, msg.from.id);
      await sendMessage(chatId, sayV.verified(String(profile.username)), removeKeyboard);
      await sendWaysToPlay(chatId, verifyLang, sayV.readyToPlay);
      return NextResponse.json({ ok: true });
    }
  } catch (e) {
    console.error("telegram webhook error", e);
  }
  return NextResponse.json({ ok: true });
}
