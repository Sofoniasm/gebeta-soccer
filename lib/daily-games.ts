/**
 * "Today's games": one post a day to the public channel and to players on Telegram, even when only one
 * game is on, so people hear from us at least once every 48 hours. The pure parts (what is due, what it
 * says) are here and are unit-tested; the sending is sendDailyGames() at the bottom.
 */
import { buttonRow } from "@/lib/channel-post";
import { eatDate } from "@/lib/round-slots";
import { matchWeight } from "@/lib/top-matches";

export interface DigestMatch {
  kickoff_at: string;
  competition: string | null;
  home_team: string;
  away_team: string;
}

/** The post goes out from this hour (Addis time) on, and not after the evening cut-off. */
export const DIGEST_FROM_HOUR = 8;
export const DIGEST_TO_HOUR = 21;
/** Games kicking off within this many hours are listed; the first one must be at least 30 minutes away. */
export const DIGEST_LOOKAHEAD_HOURS = 24;
export const DIGEST_MAX_LISTED = 5;

const eatHour = (now: number) => (new Date(now).getUTCHours() + 3) % 24;
export const isDigestHour = (now: number) => eatHour(now) >= DIGEST_FROM_HOUR && eatHour(now) < DIGEST_TO_HOUR;

const clock = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Addis_Ababa", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The games to talk about: how many there are in the next 24 hours and the biggest few, in kickoff order. */
export function pickDigest<T extends DigestMatch>(all: T[], now: number): { total: number; listed: T[] } {
  const from = now + 30 * 60_000;
  const to = now + DIGEST_LOOKAHEAD_HOURS * 3600_000;
  const soon = all.filter((m) => Date.parse(m.kickoff_at) >= from && Date.parse(m.kickoff_at) < to);
  const listed = [...soon]
    .sort((a, b) => matchWeight(b) - matchWeight(a) || a.kickoff_at.localeCompare(b.kickoff_at))
    .slice(0, DIGEST_MAX_LISTED)
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
  return { total: soon.length, listed };
}

/** The channel post (Amharic) with the two buttons. */
export function buildDigestPost(d: { total: number; listed: DigestMatch[] }, o: { siteUrl: string; botUsername?: string; miniAppName?: string }) {
  const rows = d.listed.map((m) => `• ${esc(m.home_team)} – ${esc(m.away_team)} · ${clock(m.kickoff_at)}`);
  const more = d.total > d.listed.length ? [`… እና ሌሎች ${d.total - d.listed.length}`] : [];
  const lines = [
    "⚽ <b>የዛሬ ጨዋታዎች</b>",
    "",
    d.total === 1 ? "በቀጣዮቹ 24 ሰዓታት ውስጥ 1 ጨዋታ አለ፦" : `በቀጣዮቹ 24 ሰዓታት ውስጥ ${d.total} ጨዋታዎች አሉ፦`,
    "",
    ...rows,
    ...more,
    "",
    "ግምትዎን ያስገቡ፣ ከጓደኞችዎ ጋር ይወዳደሩ!",
  ];
  const row = buttonRow({ ...o, label: "▶️ ጨዋታዎቹን ይመልከቱ", path: "/fixtures", startParam: "" });
  return { text: lines.join("\n"), reply_markup: { inline_keyboard: [row] } };
}

/** The same news for one player (app and Telegram). English; translated when shown or sent (lib/i18n/notifications.ts). */
export function digestPlayerNote(d: { total: number; listed: DigestMatch[] }) {
  // The biggest of the listed games (not the earliest: a smaller game may kick off before it).
  const big = [...d.listed].sort((a, b) => matchWeight(b) - matchWeight(a) || a.kickoff_at.localeCompare(b.kickoff_at))[0];
  return {
    kind: "daily_games",
    title: "⚽ Today's games",
    body: `${d.total} game${d.total === 1 ? "" : "s"} in the next 24 hours, the big one: ${big.home_team} v ${big.away_team} at ${clock(big.kickoff_at)}. Make your picks.`,
    link: "/fixtures",
  };
}

/**
 * Send today's post once. The daily_posts row (0098) is the claim. Skipped when a round was announced in
 * the last 12 hours (that post is the day's news) or when no game is on. Never throws.
 */
export async function sendDailyGames(now = Date.now()): Promise<string[]> {
  const out: string[] = [];
  try {
    if (!isDigestHour(now)) return out;
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const { ALL_COMPETITIONS, getSiteSettings } = await import("@/lib/site-settings");
    const { sendChannelMessage, telegramMiniApp, TELEGRAM_BOT_USERNAME } = await import("@/lib/telegram");
    const { SITE_URL } = await import("@/lib/site");
    const { pushNotifications } = await import("@/lib/notify");
    const admin = createAdminClient();

    const { count: recent } = await admin.from("rounds").select("id", { count: "exact", head: true }).gt("announced_at", new Date(now - 12 * 3600_000).toISOString());
    if ((recent ?? 0) > 0) return out;

    const settings = await getSiteSettings();
    const leagues = ALL_COMPETITIONS.filter((c) => settings.competitions.includes(c.code)).map((c) => c.name as string);
    const { data } = await admin
      .from("matches")
      .select("kickoff_at, competition, home_team, away_team, provider")
      .eq("status", "scheduled")
      .gte("kickoff_at", new Date(now).toISOString())
      .lt("kickoff_at", new Date(now + DIGEST_LOOKAHEAD_HOURS * 3600_000).toISOString())
      .order("kickoff_at")
      .limit(300);
    const games = ((data ?? []) as (DigestMatch & { provider: string | null })[]).filter(
      (m) => m.provider !== "test" && (leagues.length === 0 || (m.competition !== null && leagues.includes(m.competition))),
    );
    const d = pickDigest(games, now);
    if (d.total === 0) return out;

    // Claim today: only one sync wins the insert.
    const day = eatDate(new Date(now));
    const { error: claimError } = await admin.from("daily_posts").insert({ day });
    if (claimError) {
      if (claimError.code !== "23505") console.error("[daily] claim (was 0098 run?):", claimError.message);
      return out;
    }

    if (process.env.TELEGRAM_BOT_TOKEN) {
      const post = buildDigestPost(d, { siteUrl: SITE_URL, botUsername: TELEGRAM_BOT_USERNAME, miniAppName: telegramMiniApp() });
      const res = await sendChannelMessage(post.text, { reply_markup: post.reply_markup, disable_web_page_preview: true });
      if (!res.ok) {
        console.error("[daily] channel post failed:", res.description);
        await admin.from("daily_posts").delete().eq("day", day); // try again at the next sync
        return [`daily games: channel post failed (${res.description ?? "unknown error"})`];
      }
    }

    // Players with Telegram, except admins, people who sent /stop and people taking a break from betting.
    const { data: players } = await admin
      .from("profiles")
      .select("id, excluded_until")
      .not("telegram_user_id", "is", null)
      .not("phone_verified_at", "is", null)
      .eq("is_admin", false)
      .eq("nudge_off", false)
      .limit(5000);
    const ids = ((players ?? []) as { id: string; excluded_until: string | null }[])
      .filter((p) => !(p.excluded_until && new Date(p.excluded_until).getTime() > now))
      .map((p) => p.id);
    if (ids.length) {
      const note = digestPlayerNote(d);
      for (let i = 0; i < ids.length; i += 500) {
        const { error } = await admin.from("notifications").insert(ids.slice(i, i + 500).map((user_id) => ({ user_id, push: true, ...note })));
        if (error) console.error("[daily] notifications:", error.message);
      }
      await pushNotifications();
    }
    out.push(`daily games: ${d.total} game(s) posted to the channel and ${ids.length} players`);
  } catch (e) {
    console.error("[daily]", (e as Error).message);
    out.push(`daily games error: ${(e as Error).message}`);
  }
  return out;
}
