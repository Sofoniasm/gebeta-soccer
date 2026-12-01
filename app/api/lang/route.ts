/**
 * POST /api/lang { lang, onlyIfUnset? } — the website's EN | አማ choice, saved for the
 * logged-in player's Telegram too, so the bot and its messages use the same language.
 * `onlyIfUnset` is the quiet background sync: it never overrides a choice made in the bot.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { saveLang, savedLang } from "@/lib/i18n/player-lang";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { lang?: string; onlyIfUnset?: boolean };
  if (body.lang !== "en" && body.lang !== "am") return NextResponse.json({ ok: false }, { status: 400 });
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  if (!user) return NextResponse.json({ ok: false });
  const { data: profile } = await createAdminClient().from("profiles").select("telegram_user_id").eq("id", user.id).maybeSingle();
  if (!profile?.telegram_user_id) return NextResponse.json({ ok: false });
  const chatId = Number(profile.telegram_user_id);
  if (!body.onlyIfUnset || !(await savedLang(chatId))) await saveLang(chatId, body.lang);
  return NextResponse.json({ ok: true });
}
