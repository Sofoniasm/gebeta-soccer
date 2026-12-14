/**
 * One weekly reminder to players who joined (phone confirmed, Telegram linked) but never deposited.
 * Server only. The database picks and marks them (claim_deposit_nudges, migration 0074): at most one a
 * week, at most 4 in total, never to admins or to someone who sent /stop. We only send in the daytime in Addis.
 * The text has no phone or bank numbers: players are sent to the admin's Telegram handle.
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

/** Claim up to `limit` due players and message them. `claimed` counts everyone marked, `sent` the messages that went out. */
export async function runDepositNudges(limit = 20, now = Date.now()): Promise<{ claimed: number; sent: number }> {
  if (!telegramEnabled() || !isNudgeHour(now)) return { claimed: 0, sent: 0 };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_deposit_nudges", { p_limit: limit });
  if (error) return { claimed: 0, sent: 0 }; // 0074 not run yet
  const { getSiteSettings } = await import("@/lib/site-settings"); // loaded here so the pure parts stay testable
  const site = await getSiteSettings(); // the USD price per Unit is set in Admin → Site
  const rows = (data ?? []) as { user_id: string; chat_id: number | string }[];
  let sent = 0;
  for (const row of rows) {
    const chatId = Number(row.chat_id);
    const lang = (await savedLang(chatId)) ?? DEFAULT_BOT_LANG;
    // Abroad players deposit with crypto; everyone else is told to contact the admin (no phone or bank numbers).
    const { data: who } = await admin.from("profiles").select("market").eq("id", row.user_id).maybeSingle();
    const text = who?.market === "USD"
      ? BOT_TEXT[lang].depositNudgeUsd(site.crypto_usd_per_unit)
      : BOT_TEXT[lang].depositNudge(TELEGRAM_HANDLE);
    const res = await sendMessage(chatId, text, { disable_web_page_preview: true });
    if (res.ok) sent++;
    else await admin.from("profiles").update({ nudge_off: true }).eq("id", row.user_id); // they blocked the bot
    await new Promise((r) => setTimeout(r, 50)); // stay well under Telegram's 30 messages a second
  }
  return { claimed: rows.length, sent };
}

export async function sendDepositNudges(now = Date.now()): Promise<number> {
  return (await runDepositNudges(20, now)).sent;
}

/** How many players would get the reminder right now (same rules as claim_deposit_nudges). Does not mark anyone. */
export async function dueDepositNudgeCount(): Promise<number> {
  const admin = createAdminClient();
  const twoDays = new Date(Date.now() - 2 * 86_400_000).toISOString();
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await admin
    .from("profiles")
    .select("id")
    .not("telegram_user_id", "is", null)
    .not("phone_verified_at", "is", null)
    .eq("is_admin", false)
    .eq("nudge_off", false)
    .lt("nudge_count", 4)
    .lt("created_at", twoDays)
    .or(`last_nudge_at.is.null,last_nudge_at.lt.${week}`);
  const ids = ((data ?? []) as { id: string }[]).map((p) => p.id);
  if (!ids.length) return 0;
  const { data: paid } = await admin.from("wallet_ledger").select("user_id").eq("kind", "deposit").in("user_id", ids);
  const has = new Set(((paid ?? []) as { user_id: string }[]).map((r) => r.user_id));
  return ids.filter((id) => !has.has(id)).length;
}

/** Send BOTH language versions (and the abroad one) to ONE chat, marked as a test. Marks nobody. */
export async function sendDepositNudgeTest(chatId: number): Promise<boolean> {
  if (!telegramEnabled()) return false;
  const { getSiteSettings } = await import("@/lib/site-settings");
  const site = await getSiteSettings();
  const parts = [
    `🧪 TEST 1/3 · English (only you got this)\n\n${BOT_TEXT.en.depositNudge(TELEGRAM_HANDLE)}`,
    `🧪 TEST 2/3 · አማርኛ (only you got this)\n\n${BOT_TEXT.am.depositNudge(TELEGRAM_HANDLE)}`,
    `🧪 TEST 3/3 · abroad / crypto version (only you got this)\n\n${BOT_TEXT.en.depositNudgeUsd(site.crypto_usd_per_unit)}`,
  ];
  let ok = true;
  for (const text of parts) {
    const res = await sendMessage(chatId, text, { disable_web_page_preview: true });
    if (!res.ok) ok = false;
  }
  return ok;
}
