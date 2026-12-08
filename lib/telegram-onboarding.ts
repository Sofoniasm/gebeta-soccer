/**
 * Sign-up inside the Telegram bot chat (server only).
 *  1. a new Telegram user (not linked to a player yet) opens the bot → we ask for their date of birth (18+ only);
 *  2. a valid adult date → we ask them to share their phone number (Telegram vouches it is theirs);
 *  3. the shared number creates the account (see the contact branch of the webhook) and the Mini App opens
 *     straight into it, with the age already saved.
 * Under 18 is declined, but the chat stays open so a mistyped date can be sent again.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, shareContactKeyboard } from "@/lib/telegram";
import { isSignupQuestion, parseDob, safeNextPath } from "@/lib/onboarding";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { DEFAULT_BOT_LANG, savedLang } from "@/lib/i18n/player-lang";
import type { Lang } from "@/lib/i18n";

const chatLang = async (chatId: number): Promise<Lang> => (await savedLang(chatId)) ?? DEFAULT_BOT_LANG;

const MAX_AGE_MS = 7 * 86_400_000; // a half-finished sign-up is forgotten after a week

interface Row {
  chat_id: number;
  step: "dob" | "phone";
  dob: string | null;
  next_path: string | null;
  updated_at: string;
}

async function getRow(chatId: number): Promise<Row | null> {
  const admin = createAdminClient();
  const { data } = await admin.from("telegram_onboarding").select("chat_id, step, dob, next_path, updated_at").eq("chat_id", chatId).maybeSingle();
  const row = (data as Row | null) ?? null;
  if (row && Date.now() - new Date(row.updated_at).getTime() > MAX_AGE_MS) {
    await admin.from("telegram_onboarding").delete().eq("chat_id", chatId);
    return null;
  }
  return row;
}

/** A new Telegram user: ask the first question. `next` = where "Play" should lead them afterwards. */
export async function startOnboarding(chatId: number, next?: string | null): Promise<void> {
  await createAdminClient()
    .from("telegram_onboarding")
    .upsert({ chat_id: chatId, step: "dob", dob: null, next_path: safeNextPath(next), updated_at: new Date().toISOString() }, { onConflict: "chat_id" });
  await sendMessage(chatId, BOT_TEXT[await chatLang(chatId)].askDob);
}

/**
 * Ask the waiting question again: in full after /amharic or /english in the middle of a sign-up,
 * or in short after the bot answered something else.
 */
export async function repeatOnboardingQuestion(chatId: number, short = false): Promise<void> {
  const row = await getRow(chatId);
  if (!row) return;
  const lang = await chatLang(chatId);
  const say = BOT_TEXT[lang];
  if (row.step === "phone") await sendMessage(chatId, short ? say.remindPhone : say.askPhone, shareContactKeyboard(lang));
  else await sendMessage(chatId, short ? say.remindDob : say.askDob);
}

/** Text typed while a sign-up is in progress. Returns true when it was part of the sign-up (so nothing else answers it). */
export async function handleOnboardingText(chatId: number, text: string): Promise<boolean> {
  const row = await getRow(chatId);
  if (!row || isSignupQuestion(text)) return false; // a question: the help assistant answers it
  const lang = await chatLang(chatId);
  const say = BOT_TEXT[lang];
  if (row.step === "phone") {
    await sendMessage(chatId, say.remindPhone, shareContactKeyboard(lang));
    return true;
  }
  const r = parseDob(text, new Date(), lang === "am" ? "ethiopian" : "gregorian");
  if (!r.ok) {
    // Someone we declined is never reminded to come back.
    if (r.reason === "under18") await createAdminClient().from("telegram_onboarding").update({ reminded_at: new Date().toISOString() }).eq("chat_id", chatId);
    await sendMessage(chatId, r.reason === "under18" ? say.under18 : r.reason === "invalid" ? say.invalidDob : say.badFormat);
    return true;
  }
  await createAdminClient().from("telegram_onboarding").update({ step: "phone", dob: r.iso, updated_at: new Date().toISOString() }).eq("chat_id", chatId);
  await sendMessage(chatId, say.askPhone, shareContactKeyboard(lang));
  return true;
}

/** Read and forget the sign-up answers (called when the shared number arrives). */
export async function finishOnboarding(chatId: number): Promise<{ dob: string | null; next_path: string | null } | null> {
  const row = await getRow(chatId);
  if (!row) return null;
  await createAdminClient().from("telegram_onboarding").delete().eq("chat_id", chatId);
  return { dob: row.step === "phone" ? row.dob : null, next_path: row.next_path };
}

/** Where the chat sign-up stands: "dob" (the bot asked and waits for the date of birth), "phone", or null (no sign-up going on). */
export async function onboardingStep(chatId: number): Promise<"dob" | "phone" | null> {
  return (await getRow(chatId))?.step ?? null;
}
