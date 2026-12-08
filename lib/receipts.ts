/**
 * A picture sent to the bot (a payment receipt, or a screenshot of a problem) goes privately to
 * the admins on Telegram, with who sent it, and is kept as a support request so they can answer.
 * No money moves here: the admin checks the payment and adds it in Admin → Deposits. Server only.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, tg } from "@/lib/telegram";
import { SITE_URL as SITE } from "@/lib/site";
import { getSiteSettings } from "@/lib/site-settings";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { formatKickoff } from "@/lib/format";
import { formatUnits } from "@/lib/money";
import type { Lang } from "@/lib/i18n";

export const RECEIPTS_PER_HOUR = 5;

export interface PictureMessage {
  message_id: number;
  caption?: string;
  media_group_id?: string;
  photo?: { file_unique_id: string }[];
  document?: { file_unique_id: string; mime_type?: string };
}

interface Sender { id: number; username?: string; first_name?: string; last_name?: string }

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function handlePicture(chatId: number, from: Sender, msg: PictureMessage, lang: Lang): Promise<void> {
  const say = BOT_TEXT[lang];
  // Telegram sends a photo in several sizes; the last one is the full picture.
  const file = msg.photo?.at(-1) ?? (/^(image\/|application\/pdf$)/.test(msg.document?.mime_type ?? "") ? msg.document : undefined);
  if (!file) {
    await sendMessage(chatId, say.pictureOnly);
    return;
  }
  const admin = createAdminClient();
  const { telegram_support } = await getSiteSettings();

  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { data: lately } = await admin.from("support_requests").select("id").eq("chat_id", chatId).not("file_unique_id", "is", null).gt("created_at", hourAgo);
  if ((lately?.length ?? 0) >= RECEIPTS_PER_HOUR) {
    await sendMessage(chatId, say.pictureTooMany(telegram_support), { disable_web_page_preview: true });
    return;
  }

  const { data: me } = await admin.from("profiles").select("id, username, phone_number, balance_units").eq("telegram_user_id", from.id).maybeSingle();
  const { data: before } = await admin
    .from("support_requests")
    .select("chat_id, created_at, contact")
    .eq("file_unique_id", file.file_unique_id)
    .order("created_at", { ascending: true })
    .limit(1);
  const earlier = before?.[0] as { created_at: string; contact: { username?: string | null; telegram_name?: string | null } | null } | undefined;

  const contact = {
    username: me?.username ?? null,
    phone: me?.phone_number ?? null,
    telegram_id: from.id,
    telegram_username: from.username ? `@${from.username}` : null,
    telegram_name: [from.first_name, from.last_name].filter(Boolean).join(" ") || null,
  };
  const words = (msg.caption ?? "").trim().slice(0, 300);
  const row = { user_id: me?.id ?? null, chat_id: chatId, channel: "telegram", question: `📎 Picture sent to the bot (receipt or screenshot)${words ? `: ${words}` : ""}`, contact };
  let saved = await admin.from("support_requests").insert({ ...row, file_unique_id: file.file_unique_id }).select("id").single();
  if (saved.error) saved = await admin.from("support_requests").insert(row).select("id").single(); // 0073 not run yet
  const id = saved.data?.id ?? "";

  const caption = [
    `🧾 <b>Picture from a player</b>${id ? ` (request #${id})` : ""}`,
    me ? `Account: <b>${esc(String(me.username))}</b> · ${esc(String(me.phone_number ?? "no phone"))}` : "No account yet",
    me ? `Balance: ${formatUnits(Number(me.balance_units))}` : "",
    `Telegram: ${esc([contact.telegram_username, contact.telegram_name].filter(Boolean).join(" · ") || String(from.id))}`,
    words ? `Their words: ${esc(words)}` : "",
    earlier ? `⚠️ <b>This same picture was already sent</b> on ${formatKickoff(earlier.created_at)} by ${esc(earlier.contact?.username ?? earlier.contact?.telegram_name ?? "someone")}.` : "",
    "",
    "Before adding money, find the payment in your own Telebirr or CBE.",
  ].filter((line, i, all) => line || all[i - 1]).join("\n");

  const addMoney = `/admin/deposits${me ? `?player=${encodeURIComponent(String(me.username))}` : ""}`;
  const keyboard = (button: (path: string) => Record<string, unknown>) => ({
    inline_keyboard: [[{ text: "➕ Add money", ...button(addMoney) }, { text: "💬 Answer", ...button("/admin/support") }]],
  });
  const { data: admins } = await admin.from("profiles").select("telegram_user_id").eq("is_admin", true).not("telegram_user_id", "is", null);
  let delivered = 0;
  for (const a of (admins ?? []) as { telegram_user_id: number }[]) {
    const copy = (reply_markup: Record<string, unknown>) =>
      tg("copyMessage", { chat_id: Number(a.telegram_user_id), from_chat_id: chatId, message_id: msg.message_id, caption, parse_mode: "HTML", reply_markup });
    // Telegram signs the admin in on the website; if it refuses that button, a plain link.
    let res = await copy(keyboard((path) => ({ login_url: { url: `${SITE}/api/telegram/login?next=${encodeURIComponent(path)}` } })));
    if (!res.ok) res = await copy(keyboard((path) => ({ url: `${SITE}${path}` })));
    if (res.ok) delivered++;
    else console.error("receipt to admin:", res.description);
  }
  if (!delivered) {
    // Never tell a player we have it when no person got it.
    await sendMessage(chatId, say.pictureFailed(telegram_support), { disable_web_page_preview: true });
    return;
  }
  // Several pictures sent together get one answer.
  if (msg.media_group_id && lately?.length) return;
  await sendMessage(chatId, say.pictureReceived(Boolean(me)));
}
