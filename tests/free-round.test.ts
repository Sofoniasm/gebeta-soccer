import { test } from "node:test";
import assert from "node:assert/strict";
import { freeRoundPayouts, isFreeRound } from "../lib/free-round";
import { buildRoundAnnouncement, buildWinnersPost } from "../lib/channel-post";

const standings = [
  { userId: "1", rank: 1 },
  { userId: "2", rank: 2 },
];

test("free round: only rounds with a prize are free", () => {
  assert.equal(isFreeRound({ free_prize_units: "5.00" }), true);
  assert.equal(isFreeRound({ free_prize_units: null }), false);
  assert.equal(isFreeRound({}), false);
});

test("free round: the best slip takes the whole prize", () => {
  assert.deepEqual(freeRoundPayouts({ prizeUnits: 5, minPlayers: 20, players: 20, standings }), [{ userId: "1", units: 5 }]);
});

test("free round: ties share, rounded down so the house never pays more than the prize", () => {
  const tied = ["1", "2", "3"].map((userId) => ({ userId, rank: 1 }));
  const out = freeRoundPayouts({ prizeUnits: 5, minPlayers: 2, players: 30, standings: tied });
  assert.deepEqual(out.map((p) => p.units), [1.66, 1.66, 1.66]);
});

test("free round: no prize below the player minimum", () => {
  assert.deepEqual(freeRoundPayouts({ prizeUnits: 5, minPlayers: 20, players: 19, standings }), []);
});

test("free round: the channel says it is free and shows the prize, not a pool", () => {
  const open = buildRoundAnnouncement({ roundId: 1, name: "Free weekly", slot: null, matchCount: 10, lockAt: "2030-01-01T12:00:00Z", feeUnits: 1, freePrizeUnits: 5, freeMinPlayers: 20, siteUrl: "https://example.test" });
  assert.match(open.text, /ነጻ/);
  assert.match(open.text, /1,000 ብር/);
  assert.match(open.text, /20 ተጫዋቾች/);
  const won = buildWinnersPost({ roundName: "Free weekly", winners: [{ username: "abel", units: 5, rank: 1 }], poolUnits: 0, free: true, players: 25, siteUrl: "https://example.test" });
  assert.match(won!.text, /ነጻ ዙር/);
  assert.doesNotMatch(won!.text, /ገንዳ/);
});
