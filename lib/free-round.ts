/**
 * Free rounds (migration 0089): no entry fee, one slip per player, a fixed prize paid by the house,
 * and only when enough players took part. Pure, so it is easy to test.
 */
export interface FreeRoundFields {
  free_prize_units?: number | string | null;
  free_min_players?: number | null;
}

export const DEFAULT_FREE_PRIZE_UNITS = 5;
export const DEFAULT_FREE_MIN_PLAYERS = 20;

export const isFreeRound = (r: FreeRoundFields): boolean => Number(r.free_prize_units ?? 0) > 0;

export const freeMinPlayers = (r: FreeRoundFields): number => Number(r.free_min_players ?? DEFAULT_FREE_MIN_PLAYERS);

/** The best-ranked slips share the prize equally, rounded down to the cent. Nothing below the player minimum. */
export function freeRoundPayouts(input: {
  prizeUnits: number;
  minPlayers: number;
  players: number;
  standings: { userId: string; rank: number }[];
}): { userId: string; units: number }[] {
  if (input.players < input.minPlayers) return [];
  const winners = input.standings.filter((s) => s.rank === 1);
  if (winners.length === 0) return [];
  const each = Math.floor(Math.round(input.prizeUnits * 100) / winners.length) / 100;
  return each > 0 ? winners.map((w) => ({ userId: w.userId, units: each })) : [];
}
