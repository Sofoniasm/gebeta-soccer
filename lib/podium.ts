/**
 * 2nd and 3rd place prizes, for very big paid rounds only. Pure, so it is easy to test.
 *
 * Every paid slip gets its own stake back; the money won from the other players (after the
 * house fee) is split 60 / 25 / 15 between 1st, 2nd and 3rd. Slips level on every tie-break
 * share the places they cover. The total never goes above what settle_round_slips allows
 * for that many winners, so no database change is needed.
 */
import { fairPrize } from "@/lib/settlement";

export const PODIUM_MIN_PLAYERS = 1000;
export const PODIUM_SHARES = [60, 25, 15] as const;

export const isPodiumRound = (players: number): boolean => players >= PODIUM_MIN_PLAYERS;

export function podiumPayouts(input: {
  stakeUnits: number;
  houseCut: number;
  /** Number of slips in the round. */
  entrants: number;
  /** Competition ranking: level slips share a rank, the next rank skips (1, 1, 3). */
  standings: { userId: string; rank: number }[];
}): { userId: string; units: number }[] {
  const paid = input.standings.filter((s) => s.rank <= PODIUM_SHARES.length);
  if (paid.length === 0) return [];
  const stake = Math.round(input.stakeUnits * 100);
  const fund = fairPrize(stake, input.entrants, paid.length, input.houseCut).prizeFundCents;
  const extra = fund - stake * Math.min(paid.length, input.entrants);
  const sizes = new Map<number, number>();
  for (const s of paid) sizes.set(s.rank, (sizes.get(s.rank) ?? 0) + 1);
  // Percent of the extra money for one slip at this rank.
  const percentEach = (rank: number) => {
    const size = sizes.get(rank)!;
    const covered = PODIUM_SHARES.slice(rank - 1, rank - 1 + size).reduce((a: number, b) => a + b, 0);
    return covered / size;
  };
  // When fewer than three places exist at all, the shares in use are scaled up to the whole fund.
  const used = [...sizes.keys()].reduce((sum, rank) => sum + percentEach(rank) * sizes.get(rank)!, 0);
  return paid
    .map((s) => ({ userId: s.userId, units: (stake + Math.floor((extra * percentEach(s.rank)) / used + 1e-6)) / 100 }))
    .filter((p) => p.units > 0);
}
