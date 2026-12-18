/**
 * Sends the match-day alerts (server only). Called by every match sync.
 *  - reminder: to the channel, and to players with a linked Telegram who have not joined the round;
 *  - live: to the channel, and to the players who are in the round.
 * Each is claimed in the database (rounds.reminded_at / live_at, 0067) before sending, so it goes out once.
 * Never throws.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getRoundPool, testRoundIds } from "@/lib/rounds";
import { pushNotifications } from "@/lib/notify";
import { sendChannelMessage, telegramMiniApp, TELEGRAM_BOT_USERNAME } from "@/lib/telegram";
import { SITE_URL } from "@/lib/site";
import { isFreeRound } from "@/lib/free-round";
import { buildChannelAlert, dueAlert, hoursLeft, playerAlert, progressAlerts, progressDue } from "@/lib/round-alerts";

type Round = { id: number; name: string; reminded_at: string | null; live_at: string | null; auto_slot: string | null; free_prize_units: number | string | null; market?: string };

export async function sendRoundAlerts(now = Date.now()): Promise<string[]> {
  const out: string[] = [];
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("rounds")
      .select("id, name, reminded_at, live_at, auto_slot, free_prize_units, market")
      .in("status", ["open", "locked"])
      .or("auto_slot.not.is.null,free_prize_units.gt.0")
      .order("id", { ascending: false })
      .limit(10);
    if (error) {
      console.error("[alerts] cannot read rounds (was 0067 run?):", error.message);
      return out;
    }
    // Same rule as the channel announcement: automatic rounds, and free rounds made by hand (not the abroad ones).
    const rounds = ((data ?? []) as Round[]).filter((r) => r.auto_slot || (isFreeRound(r) && r.market !== "USD"));
    if (rounds.length === 0) return out;
    const test = await testRoundIds(admin, rounds.map((r) => r.id));
    const { data: ms } = await admin.from("matches").select("round_id, kickoff_at, status").in("round_id", rounds.map((r) => r.id));
    const matches = (ms ?? []) as { round_id: number; kickoff_at: string; status: string }[];

    for (const r of rounds) {
      if (test.has(r.id)) continue; // test rounds are never public
      const lockAt = matches
        .filter((m) => m.round_id === r.id && !["postponed", "cancelled"].includes(m.status))
        .map((m) => m.kickoff_at)
        .sort()[0];
      if (!lockAt) continue;
      const kind = dueAlert(lockAt, now, r);
      const hours = hoursLeft(lockAt, now);
      if (!kind) continue;

      // Claim it first: only one sync wins this update.
      const column = kind === "reminder" ? "reminded_at" : "live_at";
      const { data: claimed } = await admin.from("rounds").update({ [column]: new Date(now).toISOString() }).eq("id", r.id).is(column, null).select("id");
      if ((claimed ?? []).length === 0) continue;

      const { data: slips } = await admin.from("slips").select("user_id").eq("round_id", r.id);
      const joined = new Set(((slips ?? []) as { user_id: string }[]).map((s) => s.user_id));
      const pool = await getRoundPool(admin, r.id);

      if (process.env.TELEGRAM_BOT_TOKEN) {
        const post = buildChannelAlert(kind, { roundId: r.id, name: r.name, lockAt, hours, players: pool.players, siteUrl: SITE_URL, botUsername: TELEGRAM_BOT_USERNAME, miniAppName: telegramMiniApp() });
        const res = await sendChannelMessage(post.text, { reply_markup: post.reply_markup, disable_web_page_preview: true });
        if (!res.ok) console.error(`[alerts] channel ${kind} failed for round ${r.id}:`, res.description);
      }

      let ids = [...joined];
      if (kind === "reminder") {
        const { data: players } = await admin
          .from("profiles")
          .select("id, excluded_until")
          .not("telegram_user_id", "is", null)
          .not("phone_verified_at", "is", null)
          .limit(5000);
        ids = ((players ?? []) as { id: string; excluded_until: string | null }[])
          // never nudge somebody who is taking a break from betting
          .filter((p) => !joined.has(p.id) && !(p.excluded_until && new Date(p.excluded_until).getTime() > now))
          .map((p) => p.id);
      }
      if (ids.length) {
        const note = playerAlert(kind, { roundId: r.id, name: r.name, lockAt, hours });
        const { error: insertError } = await admin.from("notifications").insert(ids.map((user_id) => ({ user_id, push: true, ...note })));
        if (insertError) console.error(`[alerts] notifications for round ${r.id}:`, insertError.message);
        else await pushNotifications(ids.length > 100 ? undefined : ids); // a long id list does not fit in one request
      }
      out.push(`${r.name}: ${kind} sent (${ids.length} players)`);
    }
  } catch (e) {
    console.error("[alerts]", (e as Error).message);
    out.push(`alerts error: ${(e as Error).message}`);
  }
  return out;
}

/**
 * "Your score so far", once per round, to the players in it (app and Telegram).
 * Claimed in rounds.progress_at (0091) before sending. Never throws.
 */
export async function sendRoundProgress(now = Date.now()): Promise<string[]> {
  const out: string[] = [];
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.from("rounds").select("id, name").in("status", ["open", "locked"]).is("progress_at", null).order("id", { ascending: false }).limit(20);
    if (error) {
      console.error("[progress] cannot read rounds (was 0091 run?):", error.message);
      return out;
    }
    for (const r of (data ?? []) as { id: number; name: string }[]) {
      const { data: ms } = await admin.from("matches").select("id, status, actual_home_score, actual_away_score").eq("round_id", r.id);
      const matches = ((ms ?? []) as { id: number; status: string; actual_home_score: number | null; actual_away_score: number | null }[]).filter((m) => !["postponed", "cancelled"].includes(m.status));
      const finished = matches.flatMap((m) =>
        m.status === "finished" && m.actual_home_score !== null && m.actual_away_score !== null ? [{ matchId: m.id, home: m.actual_home_score, away: m.actual_away_score }] : [],
      );
      if (!progressDue(matches.length, finished.length)) continue;

      const { data: claimed } = await admin.from("rounds").update({ progress_at: new Date(now).toISOString() }).eq("id", r.id).is("progress_at", null).select("id");
      if ((claimed ?? []).length === 0) continue;

      const { data: slips } = await admin.from("slips").select("id, user_id").eq("round_id", r.id);
      const list = (slips ?? []) as { id: number; user_id: string }[];
      if (list.length === 0) continue;
      const { data: picks } = await admin.from("slip_picks").select("slip_id, match_id, home, away").in("slip_id", list.map((s) => s.id));
      const notes = progressAlerts({ roundId: r.id, name: r.name, total: matches.length, finished, slips: list, picks: (picks ?? []) as { slip_id: number; match_id: number; home: number; away: number }[] });
      const { error: insertError } = await admin.from("notifications").insert(notes.map((n) => ({ ...n, push: true })));
      if (insertError) console.error(`[progress] notifications for round ${r.id}:`, insertError.message);
      else await pushNotifications(notes.length > 100 ? undefined : notes.map((n) => n.user_id));
      out.push(`${r.name}: score so far sent (${notes.length} players)`);
    }
  } catch (e) {
    console.error("[progress]", (e as Error).message);
  }
  return out;
}
