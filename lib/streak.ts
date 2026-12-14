/** Weekly streak: how many weeks in a row (Monday to Sunday, Ethiopian time) a player joined a paid round. Pure. */
const EAT_MS = 3 * 3600_000;
const WEEK_MS = 7 * 86_400_000;
// 1 January 1970 was a Thursday, so shift by three days to make weeks start on Monday.
const weekOf = (ms: number) => Math.floor((ms + EAT_MS + 3 * 86_400_000) / WEEK_MS);

export function weekStreak(joinedAt: string[], now = Date.now()): { weeks: number; playedThisWeek: boolean } {
  const weeks = new Set(joinedAt.map((d) => weekOf(new Date(d).getTime())));
  const current = weekOf(now);
  const playedThisWeek = weeks.has(current);
  // A streak is still alive until this week ends without a slip.
  let w = playedThisWeek ? current : current - 1;
  let n = 0;
  while (weeks.has(w)) {
    n++;
    w--;
  }
  return { weeks: n, playedThisWeek };
}

/** Weeks count from here, the same date as in 0092. */
export const STREAK_START = "2026-12-14T00:00:00+03:00";

/** When each slip that still costs something was paid: a refunded slip does not count. */
export function stakedDates(rows: { slip_id: number | null; amount_units: number; kind: string; created_at: string }[]): string[] {
  const net = new Map<number, number>();
  for (const r of rows) if (r.slip_id !== null) net.set(r.slip_id, (net.get(r.slip_id) ?? 0) + Number(r.amount_units));
  return rows.filter((r) => r.kind === "entry_fee" && r.slip_id !== null && net.get(r.slip_id)! < 0).map((r) => r.created_at);
}

/** The bonus itself is paid by the database (0092); these are for the words on screen. */
export const STREAK_BONUS_EVERY = 4;
export const STREAK_BONUS_UNITS = 0.5;
