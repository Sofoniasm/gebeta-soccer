/**
 * Counting visitors (server only). Never throws: a failed count must not break a page or the bot.
 */
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type VisitSource = "web" | "miniapp" | "bot";

export async function recordVisit(source: VisitSource, visitor: string, userId: string | null = null): Promise<void> {
  try {
    const { error } = await createAdminClient().rpc("record_visit", { p_source: source, p_visitor: visitor, p_user_id: userId });
    if (error) console.error("[visits]", error.message); // e.g. 0071 not run yet
  } catch (e) {
    console.error("[visits]", (e as Error).message);
  }
}

/** One person writing to the bot, kept as a one-way hash of their chat. */
export function recordBotVisit(chatId: number): Promise<void> {
  const visitor = createHash("sha256").update(`visit:${process.env.TELEGRAM_BOT_TOKEN ?? ""}:${chatId}`).digest("hex").slice(0, 32);
  return recordVisit("bot", visitor);
}
