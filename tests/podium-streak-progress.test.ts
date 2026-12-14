import { test } from "node:test";
import assert from "node:assert/strict";
import { isPodiumRound, podiumPayouts, PODIUM_MIN_PLAYERS } from "../lib/podium";
import { fairPrize } from "../lib/settlement";
import { weekStreak, stakedDates } from "../lib/streak";
import { progressAlerts, progressDue } from "../lib/round-alerts";
import { translateNotification } from "../lib/i18n/notifications";

const ranked = (ranks: number[]) => ranks.map((rank, i) => ({ userId: String(i + 1), rank }));
const pay = (ranks: number[], entrants = 1000) => podiumPayouts({ stakeUnits: 1, houseCut: 0.3, entrants, standings: ranked(ranks) }).map((p) => p.units);
const sum = (a: number[]) => Math.round(a.reduce((x, y) => x + y, 0) * 100) / 100;
const limit = (winners: number, entrants = 1000) => fairPrize(100, entrants, winners, 0.3).prizeFundCents / 100;

test("podium prizes start at 1,000 players", () => {
  assert.equal(PODIUM_MIN_PLAYERS, 1000);
  assert.equal(isPodiumRound(999), false);
  assert.equal(isPodiumRound(1000), true);
});

test("podium: 60/25/15 of the money won from others, stake back to each", () => {
  const out = pay([1, 2, 3, 4]);
  // 997 losers x 1 Unit x 70% = 697.9
  assert.deepEqual(out, [419.73, 175.47, 105.68]);
  assert.ok(sum(out) <= limit(3), "never above what the database allows");
});

test("podium: level slips share the places they cover", () => {
  const two = pay([1, 1, 3]);
  assert.equal(two[0], two[1]);
  assert.ok(two[0] > two[2]);
  assert.ok(sum(two) <= limit(3));
  const five = pay([1, 1, 1, 1, 1, 6]);
  assert.equal(new Set(five).size, 1);
  assert.ok(sum(five) <= limit(5));
  const tail = pay([1, 2, 2, 2, 2]);
  assert.equal(tail.length, 5);
  assert.ok(sum(tail) <= limit(5));
});

test("streak: weeks in a row, alive until this week ends", () => {
  const now = Date.parse("2026-12-16T12:00:00Z"); // a Wednesday
  assert.deepEqual(weekStreak(["2026-12-15T10:00:00Z", "2026-12-08T10:00:00Z", "2026-12-02T10:00:00Z"], now), { weeks: 3, playedThisWeek: true });
  assert.deepEqual(weekStreak(["2026-12-08T10:00:00Z"], now), { weeks: 1, playedThisWeek: false });
  assert.equal(weekStreak(["2026-11-30T10:00:00Z"], now).weeks, 0);
});

test("score so far: due at half time of the round, one message per player, in Amharic too", () => {
  assert.equal(progressDue(10, 4), false);
  assert.equal(progressDue(10, 5), true);
  assert.equal(progressDue(10, 10), false);
  const notes = progressAlerts({
    roundId: 7,
    name: "Weekend 10",
    total: 2,
    finished: [{ matchId: 1, home: 2, away: 0 }],
    slips: [{ id: 1, user_id: "a" }, { id: 2, user_id: "a" }],
    picks: [{ slip_id: 1, match_id: 1, home: 0, away: 1 }, { slip_id: 2, match_id: 1, home: 2, away: 0 }],
  });
  assert.equal(notes.length, 1);
  assert.match(notes[0].body, /1 of 2 matches played\. Correct results: 1, exact scores: 1\./);
  const am = translateNotification(notes[0].title, notes[0].body, "am");
  assert.match(am.title, /እስካሁን/);
  assert.match(am.body ?? "", /ተጫውተዋል/);
});

test("a refunded slip does not count for the streak", () => {
  const rows = [
    { slip_id: 1, amount_units: -1, kind: "entry_fee", created_at: "2026-12-15T09:00:00Z" },
    { slip_id: 2, amount_units: -1, kind: "entry_fee", created_at: "2026-12-22T09:00:00Z" },
    { slip_id: 2, amount_units: 1, kind: "refund", created_at: "2026-12-23T09:00:00Z" },
  ];
  assert.deepEqual(stakedDates(rows), ["2026-12-15T09:00:00Z"]);
});

test("streak bonus notice reads in Amharic", () => {
  const am = translateNotification("🔥 Streak bonus", "4 weeks in a row: 0.5 Unit is in your wallet. Play it before you can withdraw it.", "am");
  assert.match(am.title, /ቦነስ/);
  assert.match(am.body ?? "", /4 ተከታታይ ሳምንታት/);
});
