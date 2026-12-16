/**
 * The admins' Telegram cards with buttons (lib/bot-admin.ts). Each sent card is remembered, so that
 * a decision made anywhere (website or bot) rewrites every admin's card and removes its buttons.
 * Nothing here ever throws: the decision itself is already saved when a card is closed.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, tg } from "@/lib/telegram";

export type CardKind = "batch" | "application" | "withdrawal";

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Send one card to one admin chat and remember the message. */
export async function sendCard(kind: CardKind, refId: number, chatId: number, text: string, extra: Record<string, unknown>): Promise<void> {
  const res = await sendMessage(chatId, text, extra);
  const messageId = (res.result as { message_id?: number } | undefined)?.message_id;
  if (!res.ok || !messageId) return;
  const { error } = await createAdminClient().from("admin_bot_cards").insert({ kind, ref_id: refId, chat_id: chatId, message_id: messageId });
  if (error) console.error("admin card not remembered (is SQL 0096 run?):", error.message);
}

/** Replace every card about this item with the result (plain text), without buttons. */
export async function closeCards(kind: CardKind, refId: number, result: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data } = await admin.from("admin_bot_cards").select("chat_id, message_id").eq("kind", kind).eq("ref_id", refId);
    const cards = (data ?? []) as { chat_id: number; message_id: number }[];
    if (!cards.length) return;
    await Promise.all(
      cards.map((c) =>
        tg("editMessageText", { chat_id: Number(c.chat_id), message_id: Number(c.message_id), text: esc(result), parse_mode: "HTML", reply_markup: { inline_keyboard: [] } }),
      ),
    );
    await admin.from("admin_bot_cards").delete().eq("kind", kind).eq("ref_id", refId);
  } catch (e) {
    console.error("close admin cards:", (e as Error).message);
  }
}
