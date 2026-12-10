/**
 * Send pending notifications to players' Telegram.
 *
 * The database creates the notifications itself (triggers on the wallet and
 * withdrawals). After any admin action that moves money we call
 * `pushNotifications()`: it claims the unsent ones (so two calls can never
 * send the same message twice) and the bot delivers them.
 * Players who haven't linked Telegram simply see them in the app.
 */
import { DEFAULT_BOT_LANG } from "@/lib/i18n/player-lang";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, telegramEnabled } from "@/lib/telegram";

import { SITE_URL as SITE } from "@/lib/site";
import { translateNotification } from "@/lib/i18n/notifications";
import { usdText } from "@/lib/usd-text";
import type { Lang } from "@/lib/i18n";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface Pending {
  id: number;
  user_id: string;
  title: string;
  body: string | null;
  link: string | null;
}

export async function pushNotifications(userIds?: string[]): Promise<void> {
  if (!telegramEnabled()) return;
  try {
    const admin = createAdminClient();

    // Claim: mark as sent first, in one statement; only rows we flipped are ours.
    let claim = admin
      .from("notifications")
      .update({ telegram_sent_at: new Date().toISOString() })
      .eq("push", true)
      .is("telegram_sent_at", null)
      .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
    if (userIds?.length) claim = claim.in("user_id", userIds);
    const { data: claimed, error } = await claim.select("id, user_id, title, body, link");
    if (error || !claimed?.length) return;

    const rows = claimed as Pending[];
    const ids = [...new Set(rows.map((r) => r.user_id))];
    const { data: profiles } = await admin.from("profiles").select("id, telegram_user_id, market").in("id", ids);
    // Abroad players read dollars: the texts are written in birr and converted when sent.
    const usdUsers = new Set((profiles ?? []).filter((p: { market?: string }) => p.market === "USD").map((p: { id: string }) => p.id));
    const usdRate = usdUsers.size ? await usdPerUnit(admin) : 0;
    const chatOf = new Map((profiles ?? []).map((p: { id: string; telegram_user_id: number | null }) => [p.id, p.telegram_user_id]));

    // Each player's saved language (the bot's /amharic, or the website's EN | አማ switch).
    const chats = [...chatOf.values()].filter(Boolean) as number[];
    const { data: prefs } = chats.length ? await admin.from("telegram_prefs").select("chat_id, lang").in("chat_id", chats) : { data: [] };
    const langs = new Map((prefs ?? []).map((p: { chat_id: number; lang: string }) => [Number(p.chat_id), p.lang]));

    const deliver = async (n: Pending) => {
      const chat = chatOf.get(n.user_id);
      if (!chat) return;
      const lang: Lang = langs.get(Number(chat)) === "en" ? "en" : DEFAULT_BOT_LANG;
      const note = translateNotification(n.title, n.body, lang);
      const usd = usdUsers.has(n.user_id);
      const title = usd ? usdText(note.title, usdRate) : note.title;
      const body = usd && note.body ? usdText(note.body, usdRate) : note.body;
      const text = `<b>${esc(title)}</b>\n${esc(body ?? "")}`;
      // "Open" button opens the right page inside the Telegram Mini App
      const open = `${SITE}/tma?next=${encodeURIComponent(n.link ?? "/dashboard")}`;
      const res = await sendMessage(Number(chat), text, {
        disable_web_page_preview: true,
        reply_markup: { inline_keyboard: [[{ text: lang === "am" ? "ገበታሶከርን ክፈት" : "Open GebetaSoccer", web_app: { url: open } }]] },
      });
      if (!res.ok) console.error("telegram notify failed:", res.description);
    };
    for (let i = 0; i < rows.length; i += 25) {
      if (i) await new Promise((r) => setTimeout(r, 1100));
      await Promise.all(rows.slice(i, i + 25).map(deliver));
    }
  } catch (e) {
    // Notifications must never break the money action itself.
    console.error("pushNotifications:", (e as Error).message);
  }
}

/** Dollars per Unit from Admin > Site (default 1.5). Read directly so this file stays free of Next.js-only imports. */
export async function usdPerUnit(admin: ReturnType<typeof createAdminClient>): Promise<number> {
  const { data } = await admin.from("site_settings").select("value").eq("key", "crypto_usd_per_unit").maybeSingle();
  const v = Number(data?.value);
  return Number.isFinite(v) && v >= 0.1 && v <= 20 ? v : 1.5;
}
