/**
 * Match-day alerts: "this round closes soon" and "the matches are live".
 * Pure functions only (what is due and what it says), so they can be unit-tested.
 * The sending is in lib/round-alerts-send.ts.
 */
import { formatKickoff } from "./format";
import { buttonRow } from "./channel-post";

/** The reminder goes out once, when the round closes within this many hours. */
export const REMIND_HOURS = 3;
/** The "live" message is only sent this soon after the first kickoff; later it is old news. */
export const LIVE_HOURS = 6;

export type AlertKind = "reminder" | "live";

/** Which alert a round needs right now, if any. `lockAt` is its first kickoff. */
export function dueAlert(lockAt: string, now: number, sent: { reminded_at: string | null; live_at: string | null }): AlertKind | null {
  const until = new Date(lockAt).getTime() - now;
  if (until > 0) return !sent.reminded_at && until <= REMIND_HOURS * 3600_000 ? "reminder" : null;
  return !sent.live_at && -until <= LIVE_HOURS * 3600_000 ? "live" : null;
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildChannelAlert(kind: AlertKind, r: { roundId: number; name: string; lockAt: string; players: number; siteUrl: string; botUsername?: string; miniAppName?: string }) {
  const joined = r.players > 0 ? [`👥 ${r.players} player${r.players === 1 ? "" : "s"} in`] : [];
  const lines =
    kind === "reminder"
      ? ["⏰ <b>Round closes soon</b>", "", `<b>${esc(r.name)}</b>`, `🔒 Closes ${formatKickoff(r.lockAt)} (EAT)`, ...joined, "", "Lock your scores before then."]
      : ["🔴 <b>Matches are live</b>", "", `<b>${esc(r.name)}</b>`, ...joined, "", "Predictions are closed. Winners are posted here when the matches are over."];
  const row =
    kind === "reminder"
      ? buttonRow({ ...r, label: "▶️ Play", path: `/dashboard?round=${r.roundId}&new=1#slip`, startParam: `r_${r.roundId}` })
      : buttonRow({ ...r, label: "📊 Follow the round", path: `/dashboard?round=${r.roundId}`, startParam: `v_${r.roundId}`, telegramLabel: "🤖 In Telegram" });
  return { text: lines.join("\n"), reply_markup: { inline_keyboard: [row] } };
}

/** The same alert for one player. Written in English; translated when shown or sent (lib/i18n/notifications.ts). */
export function playerAlert(kind: AlertKind, r: { roundId: number; name: string; lockAt: string }) {
  return kind === "reminder"
    ? {
        kind: "round_reminder",
        title: "⏰ Round closes soon",
        body: `“${r.name}” closes ${formatKickoff(r.lockAt)} EAT. Lock your scores before then.`,
        link: `/dashboard?round=${r.roundId}&new=1#slip`,
      }
    : {
        kind: "round_live",
        title: "🔴 Matches are live",
        body: `“${r.name}” has started. Your points appear as the matches are played.`,
        link: `/dashboard?round=${r.roundId}`,
      };
}
