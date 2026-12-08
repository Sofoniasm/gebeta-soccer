/**
 * Counting visitors (server only). Never throws: a failed count must not break a page or the bot.
 */
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export type VisitSource = "web" | "miniapp" | "bot";

export interface VisitOrigin {
  country?: string | null;
  city?: string | null;
  cameFrom?: string | null;
}

export async function recordVisit(source: VisitSource, visitor: string, userId: string | null = null, origin: VisitOrigin = {}): Promise<void> {
  try {
    const admin = createAdminClient();
    const basic = { p_source: source, p_visitor: visitor, p_user_id: userId };
    let { error } = await admin.rpc("record_visit", { ...basic, p_country: origin.country ?? null, p_city: origin.city ?? null, p_came_from: origin.cameFrom ?? null });
    if (error) ({ error } = await admin.rpc("record_visit", basic)); // 0072 not run yet: count without the place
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
