/**
 * Sign-up inside the Telegram bot chat: pure helpers (the answer to "are you 18 or older?").
 * The conversation itself is in lib/telegram-onboarding.ts (server only).
 */
import { BOT_TEXT } from "@/lib/i18n/bot";

/** Which age button was tapped, in either language (null: something else was typed). */
export function ageAnswer(text: string): "adult" | "minor" | null {
  const t = text.trim();
  if (t === BOT_TEXT.en.adultButton || t === BOT_TEXT.am.adultButton) return "adult";
  if (t === BOT_TEXT.en.minorButton || t === BOT_TEXT.am.minorButton) return "minor";
  return null;
}

/** Words without any number typed during the sign-up are a question, not an answer. */
export function isSignupQuestion(text: string): boolean {
  return !/\d/.test(text);
}

/** Where to send the player to play once the account exists (only paths inside our own site). */
export function safeNextPath(p: string | null | undefined): string | null {
  return p && p.startsWith("/") && !p.startsWith("//") && p.length <= 200 ? p : null;
}
