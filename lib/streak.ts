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
