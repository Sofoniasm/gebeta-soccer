/**
 * The four markets that become automatic rounds (they replaced the time-of-day rounds).
 * Pure functions only, so they can be unit-tested. All times are Ethiopian time (EAT, UTC+3).
 *
 *  weekend  top five leagues, Saturday 00:00 to Monday 06:00
 *  ucl      Champions League, Tuesday 00:00 to Friday 06:00
 *  midweek  top five leagues, Tuesday 00:00 to Friday 06:00
 *  uel      Europa League, Thursday 00:00 to Friday 06:00 (needs a data source that has it)
 *
 * A market gets a round when at least 8 of its matches are played within two days.
 * The 10 biggest of them are picked (lib/top-matches.ts).
 */
import { eatDate, slotInfo } from "./round-slots";
import { matchWeight } from "./top-matches";

export const TOP_FIVE = ["Premier League", "Primera Division", "Serie A", "Bundesliga", "Ligue 1"];

export type MarketKey = "weekend" | "ucl" | "uel" | "midweek";

export interface Market {
  key: MarketKey;
  label: string;
  am: string;
  emoji: string;
  /** competition names as the match sync stores them */
  competitions: string[];
  /** weekday the window starts on, in EAT: 0 = Sunday */
  startDay: number;
  /** length of the window from that day's 00:00 EAT */
  hours: number;
  note: string;
}

export const MARKETS: Market[] = [
  { key: "weekend", label: "Weekend", am: "የሳምንት መጨረሻ", emoji: "🔥", competitions: TOP_FIVE, startDay: 6, hours: 54, note: "the biggest top-five league games of the weekend" },
  { key: "ucl", label: "Champions League", am: "ሻምፒዮንስ ሊግ", emoji: "⭐", competitions: ["UEFA Champions League"], startDay: 2, hours: 78, note: "the biggest Champions League games of the week" },
  { key: "midweek", label: "Midweek", am: "የሳምንት አጋማሽ", emoji: "⚡", competitions: TOP_FIVE, startDay: 2, hours: 78, note: "midweek top-five league games" },
  { key: "uel", label: "Europa League", am: "ዩሮፓ ሊግ", emoji: "🏆", competitions: ["UEFA Europa League"], startDay: 4, hours: 30, note: "the biggest Europa League games on Thursday" },
];

export const MARKET_MIN_MATCHES = 8;
export const MARKET_MAX_MATCHES = 10;
/** "within two days" */
export const MARKET_SPAN_HOURS = 54;
/** A round opens when its window starts within this many days. */
export const MARKET_OPEN_AHEAD_DAYS = 5;
/** A round is only made from matches at least this far away, so players have time. */
export const MARKET_MIN_LEAD_MINUTES = 60;

const HOUR = 3_600_000;
const EAT_OFFSET_H = 3;

export const marketInfo = (key: string | null | undefined) => MARKETS.find((m) => m.key === key) ?? null;

/** Emoji for any automatic round, old time-slot ones included. */
export const roundEmoji = (key: string | null | undefined): string | null => marketInfo(key)?.emoji ?? slotInfo(key)?.emoji ?? null;

export interface MarketWindow {
  /** EAT date the window starts on (YYYY-MM-DD); one round per market and window */
  date: string;
  start: number;
  end: number;
}

/** The windows of a market that are running now or start within the open-ahead time. */
export function marketWindows(m: Market, now = new Date()): MarketWindow[] {
  const out: MarketWindow[] = [];
  for (let add = -3; add <= MARKET_OPEN_AHEAD_DAYS; add++) {
    const date = eatDate(now, add);
    if (new Date(`${date}T00:00:00Z`).getUTCDay() !== m.startDay) continue;
    const start = Date.parse(`${date}T00:00:00Z`) - EAT_OFFSET_H * HOUR;
    const end = start + m.hours * HOUR;
    if (end > now.getTime()) out.push({ date, start, end });
  }
  return out;
}

export interface MarketMatch {
  kickoff_at: string;
  competition: string | null;
  home_team: string;
  away_team: string;
}

/**
 * The matches of one market round, in kickoff order: the 10 biggest of the best
 * two-day stretch that has at least 8. null when there is no such stretch.
 */
export function pickMarketMatches<T extends MarketMatch>(list: T[], m: Market, w: MarketWindow, now = new Date()): T[] | null {
  const earliest = Math.max(w.start, now.getTime() + MARKET_MIN_LEAD_MINUTES * 60_000);
  const time = (x: T) => Date.parse(x.kickoff_at);
  const mine = list
    .filter((x) => x.competition !== null && m.competitions.includes(x.competition) && time(x) >= earliest && time(x) < w.end)
    .sort((a, b) => time(a) - time(b));
  let best: T[] | null = null;
  let bestScore = -1;
  for (const first of mine) {
    const span = mine.filter((x) => time(x) >= time(first) && time(x) < time(first) + MARKET_SPAN_HOURS * HOUR);
    if (span.length < MARKET_MIN_MATCHES) continue;
    const top = [...span].sort((a, b) => matchWeight(b) - matchWeight(a) || time(a) - time(b)).slice(0, MARKET_MAX_MATCHES);
    const score = top.reduce((sum, x) => sum + matchWeight(x), 0);
    if (score > bestScore) {
      best = top;
      bestScore = score;
    }
  }
  return best ? best.sort((a, b) => time(a) - time(b)) : null;
}

/** "የሳምንት መጨረሻ 10 · Weekend · Sat 5 Dec" (the date is the first match's day in EAT). */
export function marketRoundName(m: Market, firstKickoff: string, matchCount: number): string {
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Addis_Ababa", weekday: "short", day: "numeric", month: "short" }).format(new Date(firstKickoff));
  return `${m.am} ${matchCount} · ${m.label} · ${day}`;
}
