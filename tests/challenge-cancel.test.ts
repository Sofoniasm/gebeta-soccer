import test from "node:test";
import assert from "node:assert/strict";
import { cancelRight, challengeError } from "../lib/challenges";

const at = (iso: string) => Date.parse(iso);
const entry = (username: string, joined_at: string) => ({ username, joined_at, is_me: false, points: null, rank: null, payout_units: null, picks: null });
const alone = [entry("laki", "2026-12-08T18:00:00Z")];
const joined = [...alone, entry("sofonias", "2026-12-08T19:00:00Z")];

test("alone: only the creator can cancel, with no time limit", () => {
  const base = { creator: "laki", is_member: true, entries: alone };
  assert.deepEqual(cancelRight({ ...base, is_creator: true }, at("2026-12-08T22:00:00Z")), { can: true, until: null });
  assert.equal(cancelRight({ ...base, is_creator: false, is_member: false }).can, false);
});

test("friend joined: any player for 15 minutes, then nobody", () => {
  for (const is_creator of [true, false]) {
    const c = { creator: "laki", is_creator, is_member: true, entries: joined };
    assert.deepEqual(cancelRight(c, at("2026-12-08T19:14:59Z")), { can: true, until: "2026-12-08T19:15:00.000Z" });
    assert.equal(cancelRight(c, at("2026-12-08T19:15:00Z")).can, false);
  }
});

test("someone outside the challenge never can; a later joiner does not restart the clock", () => {
  const entries = [...joined, entry("third", "2026-12-08T19:10:00Z")];
  const c = { creator: "laki", is_creator: false, is_member: false, entries };
  assert.equal(cancelRight(c, at("2026-12-08T19:01:00Z")).can, false);
  assert.equal(cancelRight({ ...c, is_member: true }, at("2026-12-08T19:16:00Z")).can, false);
  assert.match(challengeError("the 15 minutes to cancel are over"), /15 minutes/);
});
