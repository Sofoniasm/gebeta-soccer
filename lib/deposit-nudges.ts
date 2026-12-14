/**
 * One weekly reminder to players who joined (phone confirmed, Telegram linked) but never deposited.
 * Server only. The database picks and marks them (claim_deposit_nudges, migration 0074): at most one a
 * week, at most 4 in total, never to admins or to someone who sent /stop. We only send in the daytime in Addis.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, telegramEnabled } from "@/lib/telegram";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { DEFAULT_BOT_LANG, savedLang } from "@/lib/i18n/player-lang";
import { TELEGRAM_HANDLE } from "@/lib/config";

/** True between 09:00 and 20:00 in Addis Ababa (UTC+3 all year). Pure, so a test can check it. */
export function isNudgeHour(now: number): boolean {
  const hour = (new Date(now).getUTCHours() + 3) % 24;
  return hour >= 9 && hour < 20;
}

export async function sendDepositNudges(now = Date.now()): Promise<number> {
  if (!telegramEnabled() || !isNudgeHour(now)) return 0;
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_deposit_nudges", { p_limit: 20 });
  if (error) return 0; // 0074 not run yet
  const { getSiteSettings } = await import("@/lib/site-settings"); // loaded here so the pure parts stay testable
  const site = await getSiteSettings(); // the Telebirr / CBE details are set in Admin → Site
  let sent = 0;
  for (const row of (data ?? []) as { user_id: string; chat_id: number | string }[]) {
    const chatId = Number(row.chat_id);
    const lang = (await savedLang(chatId)) ?? DEFAULT_BOT_LANG;
    // Abroad players deposit with crypto, not Telebirr.
    const { data: who } = await admin.from("profiles").select("market").eq("id", row.user_id).maybeSingle();
    const text = who?.market === "USD"
      ? BOT_TEXT[lang].depositNudgeUsd(site.crypto_usd_per_unit)
      : BOT_TEXT[lang].depositNudge(TELEGRAM_HANDLE); // no phone/bank numbers: players contact the admin on Telegram
    const res = await sendMessage(chatId, text, { disable_web_page_preview: true });
    if (res.ok) sent++;
    else await admin.from("profiles").update({ nudge_off: true }).eq("id", row.user_id); // they blocked the bot
  }
  return sent;
}
