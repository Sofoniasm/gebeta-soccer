import { test } from "node:test";
import assert from "node:assert/strict";
import { MIN_ROUND_MATCHES, eatDate, slotOf, slotWindow, splitRoundName } from "../lib/round-slots";

// Automatic rounds are now match markets (tests/markets.test.ts). These cover what old rounds and other pages still use.
test("slots: Ethiopian time windows", () => {
  const w = slotWindow("2026-11-12", "morning");
  assert.equal(w.start.toISOString(), "2026-11-12T03:00:00.000Z"); // 06:00 EAT
  assert.equal(w.end.toISOString(), "2026-11-12T09:00:00.000Z"); // 12:00 EAT
  const n = slotWindow("2026-11-12", "night");
  assert.equal(n.start.toISOString(), "2026-11-12T16:00:00.000Z"); // 19:00 EAT
  assert.equal(n.end.toISOString(), "2026-11-12T21:00:00.000Z"); // 24:00 EAT
  assert.equal(slotOf("2026-11-12T08:59:00Z"), "morning"); // 11:59 EAT
  assert.equal(slotOf("2026-11-12T09:00:00Z"), "evening"); // 12:00 EAT
  assert.equal(slotOf("2026-11-12T15:59:00Z"), "evening"); // 18:59 EAT
  assert.equal(slotOf("2026-11-12T16:00:00Z"), "night"); // 19:00 EAT
  assert.equal(slotOf("2026-11-12T22:00:00Z"), "late"); // 01:00 EAT next day: Late night slot
  assert.equal(slotOf("2026-11-13T02:59:00Z"), "late"); // 05:59 EAT
  assert.equal(slotOf("2026-11-13T03:00:00Z"), "morning"); // 06:00 EAT
  // 23:30 UTC on the 12th is already the 13th in Addis
  assert.equal(eatDate(new Date("2026-11-12T23:30:00Z")), "2026-11-13");
  assert.equal(eatDate(new Date("2026-11-12T20:00:00Z"), 1), "2026-11-13");
});

test("round names: split for display; rounds can still have 5 matches", () => {
  assert.equal(MIN_ROUND_MATCHES, 5);
  assert.deepEqual(splitRoundName("የሌሊት 6 · Late night · Thu 19 Nov"), { main: "የሌሊት 6", sub: "Late night · Thu 19 Nov" });
  assert.deepEqual(splitRoundName("Evening 10 · Thu 12 Nov"), { main: "Evening 10 · Thu 12 Nov", sub: null }); // older rounds unchanged
});
