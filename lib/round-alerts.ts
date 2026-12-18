/**
 * Match-day alerts: "this round closes soon" and "the matches are live".
 * Pure functions only (what is due and what it says), so they can be unit-tested.
 * The sending is in lib/round-alerts-send.ts.
 */
import { calculateMatchPoints } from "./scoring";
import { amharicRoundName, formatKickoff } from "./format";
import { buttonRow } from "./channel-post";

/** The reminder goes out once, when the round closes within this many hours. */
export const REMIND_HOURS = 3;
/** The "live" message is only sent this soon after the first kickoff; later it is old news. */
export const LIVE_HOURS = 6;

export type AlertKind = "reminder" | "live";

/** Whole hours left until the round closes, for "closes in 3 hours" (at least 1, at most REMIND_HOURS). */
export const hoursLeft = (lockAt: string, now: number): number => Math.min(REMIND_HOURS, Math.max(1, Math.ceil((new Date(lockAt).getTime() - now) / 3600_000)));

/** Which alert a round needs right now, if any. `lockAt` is its first kickoff. */
export function dueAlert(lockAt: string, now: number, sent: { reminded_at: string | null; live_at: string | null }): AlertKind | null {
  const until = new Date(lockAt).getTime() - now;
  if (until > 0) return !sent.reminded_at && until <= REMIND_HOURS * 3600_000 ? "reminder" : null;
  return !sent.live_at && -until <= LIVE_HOURS * 3600_000 ? "live" : null;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildChannelAlert(kind: AlertKind, r: { roundId: number; name: string; lockAt: string; players: number; siteUrl: string; botUsername?: string; miniAppName?: string; hours?: number }) {
  const joined = r.players > 0 ? [r.players === 1 ? "👥 1 ተጫዋች ገብቷል" : `👥 ${r.players} ተጫዋቾች ገብተዋል`] : [];
  const name = `<b>${esc(amharicRoundName(r.name))}</b>`;
  const lines =
    kind === "reminder"
      ? [`⏰ <b>ዙሩ በ${r.hours ?? REMIND_HOURS} ሰዓት ውስጥ ይዘጋል!</b>`, "", name, `🔒 የሚዘጋው፦ ${formatKickoff(r.lockAt, "am")}`, ...joined, "", "ውርርድዎን አሁን ያስቀምጡ፣ ከመዘጋቱ በፊት ግምትዎን ያስገቡ።"]
      : ["🔴 <b>ጨዋታዎቹ ጀምረዋል</b>", "", name, ...joined, "", "ግምት መስጠት ተዘግቷል። ጨዋታዎቹ ሲያልቁ አሸናፊዎቹ እዚህ ይገለጻሉ።"];
  const row =
    kind === "reminder"
      ? buttonRow({ ...r, label: "▶️ ይጫወቱ", path: `/dashboard?round=${r.roundId}&new=1#slip`, startParam: `r_${r.roundId}` })
      : buttonRow({ ...r, label: "📊 ዙሩን ይከታተሉ", path: `/dashboard?round=${r.roundId}`, startParam: `v_${r.roundId}`, telegramLabel: "🤖 በቴሌግራም" });
  return { text: lines.join("\n"), reply_markup: { inline_keyboard: [row] } };
}

/** The same alert for one player. Written in English; translated when shown or sent (lib/i18n/notifications.ts). */
export function playerAlert(kind: AlertKind, r: { roundId: number; name: string; lockAt: string; hours?: number }) {
  return kind === "reminder"
    ? {
        kind: "round_reminder",
        title: "⏰ Round closes soon",
        body: `“${r.name}” closes in about ${r.hours ?? REMIND_HOURS} hour${(r.hours ?? REMIND_HOURS) === 1 ? "" : "s"} (${formatKickoff(r.lockAt)} EAT). Place your bet before then.`,
        link: `/dashboard?round=${r.roundId}&new=1#slip`,
      }
    : {
        kind: "round_live",
        title: "🔴 Matches are live",
        body: `“${r.name}” has started. Your points appear as the matches are played.`,
        link: `/dashboard?round=${r.roundId}`,
      };
}

/** "Your score so far": due once half of a round's matches are finished, but not all of them. */
export function progressDue(total: number, finished: number): boolean {
  return total > 0 && finished < total && finished * 2 >= total;
}

/** One message per player, about their best slip on the matches finished so far. English; translated when shown or sent. */
export function progressAlerts(r: {
  roundId: number;
  name: string;
  total: number;
  finished: { matchId: number; home: number; away: number }[];
  slips: { id: number; user_id: string }[];
  picks: { slip_id: number; match_id: number; home: number; away: number }[];
}) {
  const score = new Map(r.finished.map((m) => [m.matchId, m]));
  const tally = new Map<number, { correct: number; exact: number; points: number }>();
  for (const p of r.picks) {
    const m = score.get(p.match_id);
    if (!m) continue;
    const points = calculateMatchPoints(p.home, p.away, m.home, m.away);
    const t = tally.get(p.slip_id) ?? { correct: 0, exact: 0, points: 0 };
    tally.set(p.slip_id, { correct: t.correct + (points > 0 ? 1 : 0), exact: t.exact + (p.home === m.home && p.away === m.away ? 1 : 0), points: t.points + points });
  }
  const best = new Map<string, { correct: number; exact: number; points: number }>();
  for (const s of r.slips) {
    const t = tally.get(s.id) ?? { correct: 0, exact: 0, points: 0 };
    const cur = best.get(s.user_id);
    if (!cur || t.points > cur.points) best.set(s.user_id, t);
  }
  return [...best].map(([user_id, t]) => ({
    user_id,
    kind: "round_progress",
    title: "📊 Your score so far",
    body: `“${r.name}”: ${r.finished.length} of ${r.total} matches played. Correct results: ${t.correct}, exact scores: ${t.exact}.`,
    link: `/dashboard?round=${r.roundId}`,
  }));
}
