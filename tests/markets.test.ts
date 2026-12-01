import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKETS, marketRoundName, marketWindows, pickMarketMatches, roundEmoji, type MarketMatch } from "../lib/markets";

const market = (k: string) => MARKETS.find((m) => m.key === k)!;
const game = (kickoff: string, competition = "Premier League", home = "Home", away = "Away"): MarketMatch => ({ kickoff_at: kickoff, competition, home_team: home, away_team: away });
// Tuesday 1 Dec 2026, 12:00 EAT
const now = new Date("2026-12-01T09:00:00Z");

test("the weekend window runs from Saturday 00:00 to Monday 06:00 Ethiopian time", () => {
  const [w] = marketWindows(market("weekend"), now);
  assert.equal(w.date, "2026-12-05");
  assert.equal(new Date(w.start).toISOString(), "2026-12-04T21:00:00.000Z");
  assert.equal(new Date(w.end).toISOString(), "2026-12-07T03:00:00.000Z");
});

test("a midweek window that is already running is still used", () => {
  assert.equal(marketWindows(market("ucl"), now)[0].date, "2026-12-01");
});

test("the weekend round takes the 10 biggest top-five games, in kickoff order", () => {
  const [w] = marketWindows(market("weekend"), now);
  const small = Array.from({ length: 12 }, (_, i) => game(`2026-12-05T${String(10 + i).padStart(2, "0")}:00:00Z`, "Ligue 1", `Small${i}`, `Other${i}`));
  const big = game("2026-12-06T16:30:00Z", "Premier League", "Liverpool", "Arsenal");
  const brazil = game("2026-12-05T20:00:00Z", "Campeonato Brasileiro Série A", "Santos", "Gremio");
  const picked = pickMarketMatches([big, brazil, ...small], market("weekend"), w, now)!;
  assert.equal(picked.length, 10);
  assert.ok(picked.includes(big));
  assert.ok(!picked.includes(brazil));
  assert.equal(picked[9], big);
});

test("8 games within two days make a round; 7 do not", () => {
  const [w] = marketWindows(market("ucl"), now);
  const games = Array.from({ length: 8 }, (_, i) => game(`2026-12-0${i < 4 ? 1 : 2}T${17 + (i % 4)}:00:00Z`, "UEFA Champions League", `A${i}`, `B${i}`));
  assert.equal(pickMarketMatches(games, market("ucl"), w, now)!.length, 8);
  assert.equal(pickMarketMatches(games.slice(1), market("ucl"), w, now), null);
});

test("games that start within the hour are left out", () => {
  const [w] = marketWindows(market("ucl"), now);
  const games = Array.from({ length: 8 }, (_, i) => game(`2026-12-01T09:${10 + i}:00Z`, "UEFA Champions League", `A${i}`, `B${i}`));
  assert.equal(pickMarketMatches(games, market("ucl"), w, now), null);
});

test("round names show Amharic first, and old rounds keep their emoji", () => {
  assert.equal(marketRoundName(market("weekend"), "2026-12-05T12:30:00Z", 10), "የሳምንት መጨረሻ 10 · Weekend · Sat 5 Dec");
  assert.equal(roundEmoji("weekend"), "🔥");
  assert.equal(roundEmoji("night"), "🌙");
  assert.equal(roundEmoji(null), null);
});
