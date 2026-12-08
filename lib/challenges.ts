/** Private challenges: shared types and money helpers (client + server). */
import { ETB_PER_UNIT } from "@/lib/money";
import { singleWinnerPrizeUnits } from "@/lib/settlement";
import type { HtResult, PropKey } from "@/lib/challenge-props";

/** GebetaSoccer keeps 10% of what the winner wins from the OTHER players (never of their own stake). */
export const CHALLENGE_FEE = 0.1;
export const CHALLENGE_MIN_ETB = 200;
export const CHALLENGE_MAX_ETB = 10_000_000;
export const CHALLENGE_STEP_ETB = 50;
/** Players choose how many matches. This is only a safety stop (the database has the same one, 0068). */
export const CHALLENGE_MAX_MATCHES = 100;

export const etbToUnits = (etb: number) => etb / ETB_PER_UNIT;

/**
 * What a lone winner receives when `players` people paid `stakeUnits` each:
 * their own stake back + 90% of the other players' stakes (rounded down to 0.01 Unit).
 * 2 × 300 ETB → 300 + 270 = 570 ETB.
 */
export function challengePrizeUnits(stakeUnits: number, players: number): number {
  return singleWinnerPrizeUnits(stakeUnits, players, CHALLENGE_FEE);
}

export function stakeError(etb: number): string | null {
  if (!Number.isFinite(etb) || etb < CHALLENGE_MIN_ETB) return `The stake must be at least ${CHALLENGE_MIN_ETB} ETB.`;
  if (etb > CHALLENGE_MAX_ETB) return "The stake can be at most 10,000,000 ETB.";
  if (etb % CHALLENGE_STEP_ETB !== 0) return `Use steps of ${CHALLENGE_STEP_ETB} ETB (e.g. 250, 1,000, 10,000).`;
  return null;
}

export interface ChallengeMatch {
  id: number;
  home_team: string;
  away_team: string;
  home_crest: string | null;
  away_crest: string | null;
  competition: string | null;
  kickoff_at: string;
  status: string;
  home_score: number | null;
  away_score: number | null;
  ht_home_score?: number | null;
  ht_away_score?: number | null;
}

export interface ChallengePick {
  match_id: number;
  home: number;
  away: number;
  points: number | null;
  btts?: boolean | null;
  over25?: boolean | null;
  ht?: HtResult | null;
  prop_points?: number | null;
}

export interface ChallengeEntry {
  username: string;
  is_me: boolean;
  joined_at: string;
  points: number | null;
  rank: number | null;
  payout_units: number | null;
  picks: ChallengePick[] | null;
}

export interface Challenge {
  id: number;
  code: string;
  title: string;
  stake_units: number;
  max_players: number | null;
  fee_pct: number;
  /** Extra picks switched on for this challenge (+1 point each per match). */
  props: PropKey[];
  status: "open" | "settled" | "refunded" | "cancelled";
  lock_at: string;
  prize_units: number | null;
  created_at: string;
  creator: string;
  is_creator: boolean;
  is_member: boolean;
  locked: boolean;
  players: number;
  matches: ChallengeMatch[];
  entries: ChallengeEntry[];
}

export interface MyChallenge {
  code: string;
  title: string;
  stake_units: number;
  status: Challenge["status"];
  lock_at: string;
  players: number;
  max_players: number | null;
  is_creator: boolean;
  my_rank: number | null;
  my_payout: number | null;
  matches: number;
}

/** How long after the first friend joins any player may still cancel (the database enforces it). */
export const CANCEL_WINDOW_MINUTES = 15;

/**
 * May this player cancel the (open, not yet started) challenge?
 * Alone: the creator, until the first kickoff. With friends in: any player, until `until`.
 */
export function cancelRight(
  c: Pick<Challenge, "creator" | "is_creator" | "is_member" | "entries">,
  now: number = Date.now(),
): { can: boolean; until: string | null } {
  const joins = c.entries.filter((e) => e.username !== c.creator).map((e) => Date.parse(e.joined_at));
  if (joins.length === 0) return { can: c.is_creator, until: null };
  const until = Math.min(...joins) + CANCEL_WINDOW_MINUTES * 60_000;
  return { can: c.is_member && now < until, until: new Date(until).toISOString() };
}

/** Friendly words for database errors. */
export function challengeError(m: string): string {
  if (m.includes("taking a break")) return m.replace(/^.*betting paused: /, "Betting is paused: ") + ". You can still withdraw.";
  if (m.includes("date of birth")) return "Add your date of birth on your Profile before betting (18+ only).";
  if (m.includes("18 or older")) return "You must be 18 or older to bet.";
  if (m.includes("insufficient")) return "Not enough Units in your wallet for this stake. Top up first: send the money to our Telegram admin.";
  if (m.includes("phone not verified")) return "Please confirm your phone number first (Profile).";
  if (m.includes("closed")) return "This challenge is closed: its first match has kicked off.";
  if (m.includes("already joined")) return "You are already in this challenge.";
  if (m.includes("full")) return "This challenge is full.";
  if (m.includes("extra pick")) return "Answer every extra pick (both teams to score, over/under, half-time) for every match.";
  if (m.includes("every match")) return "Enter a score for every match.";
  if (m.includes("upcoming")) return "One of the matches has started or is no longer available. Pick again.";
  if (m.includes("stake")) return "The stake must be 200 to 10,000,000 ETB, in steps of 50 ETB.";
  if (m.includes("1 to 100") || m.includes("1 to 10")) return "Pick at least one match.";
  if (m.includes("name must")) return "Give the challenge a name (3 to 60 characters).";
  if (m.includes("15 minutes to cancel")) return "The 15 minutes to cancel are over, so this challenge stays.";
  if (m.includes("can't be cancelled") || m.includes("can''t be cancelled")) return "Someone already joined, so it can't be cancelled.";
  if (m.includes("not found")) return "Challenge not found. Check the link or code.";
  return "Something went wrong. Please try again.";
}
