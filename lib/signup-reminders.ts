/**
 * One friendly reminder to someone who started signing up in the bot and stopped (server only).
 * Sent once, in the daytime in Addis, never to someone declined for being under 18.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, telegramEnabled } from "@/lib/telegram";
import { repeatOnboardingQuestion } from "@/lib/telegram-onboarding";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { DEFAULT_BOT_LANG, savedLang } from "@/lib/i18n/player-lang";

export async function sendSignupReminders(now = Date.now()): Promise<number> {
  if (!telegramEnabled()) return 0;
  const hour = (new Date(now).getUTCHours() + 3) % 24; // Addis Ababa is UTC+3 all year
  if (hour < 8 || hour >= 21) return 0;
  const admin = createAdminClient();
  const { data } = await admin
    .from("telegram_onboarding")
    .select("chat_id")
    .is("reminded_at", null)
    .lt("updated_at", new Date(now - 3600_000).toISOString()) // quiet for an hour
    .gt("updated_at", new Date(now - 6 * 86_400_000).toISOString())
    .limit(20);
  let sent = 0;
  for (const row of (data ?? []) as { chat_id: number }[]) {
    const chatId = Number(row.chat_id);
    // Mark first, so two runs at the same time cannot both send it.
    const { data: mine } = await admin
      .from("telegram_onboarding")
      .update({ reminded_at: new Date(now).toISOString() })
      .eq("chat_id", chatId)
      .is("reminded_at", null)
      .select("chat_id");
    if (!mine?.length) continue;
    // Finished another way (for example on the website): nothing to remind.
    const { data: done } = await admin.from("profiles").select("id").eq("telegram_user_id", chatId).not("phone_verified_at", "is", null).maybeSingle();
    if (done) {
      await admin.from("telegram_onboarding").delete().eq("chat_id", chatId);
      continue;
    }
    const res = await sendMessage(chatId, BOT_TEXT[(await savedLang(chatId)) ?? DEFAULT_BOT_LANG].signupReminder);
    if (!res.ok) continue; // they blocked the bot
    await repeatOnboardingQuestion(chatId, true);
    sent++;
  }
  return sent;
}
