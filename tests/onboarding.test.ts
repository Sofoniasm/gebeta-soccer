import { test } from "node:test";
import assert from "node:assert/strict";
import { ethiopianToIso, isSignupQuestion, parseDob, safeNextPath } from "../lib/onboarding";

const NOW = new Date("2026-11-21T09:00:00Z"); // 21 Nov 2026 in Addis

test("onboarding date of birth: day/month/year as people type it", () => {
  for (const [text, iso] of [
    ["14/03/1995", "1995-03-14"],
    ["14-3-1995", "1995-03-14"],
    ["14.03.1995", "1995-03-14"],
    [" 1995-03-14 ", "1995-03-14"],
    ["1/1/1990", "1990-01-01"],
    ["14 03 1995", "1995-03-14"],
  ] as const) {
    assert.deepEqual(parseDob(text, NOW), { ok: true, iso }, text);
  }
});

test("onboarding: exactly 18 today is allowed, one day younger is declined", () => {
  assert.deepEqual(parseDob("21/11/2008", NOW), { ok: true, iso: "2008-11-21" });
  assert.deepEqual(parseDob("22/11/2008", NOW), { ok: false, reason: "under18" });
  assert.deepEqual(parseDob("01/01/2015", NOW), { ok: false, reason: "under18" });
});

test("onboarding: unreadable or impossible dates are asked again, not accepted", () => {
  assert.deepEqual(parseDob("hello", NOW), { ok: false, reason: "format" });
  assert.deepEqual(parseDob("14/03/95", NOW), { ok: false, reason: "format" });
  assert.deepEqual(parseDob("14/03", NOW), { ok: false, reason: "format" });
  assert.deepEqual(parseDob("30/02/1995", NOW), { ok: false, reason: "invalid" });
  assert.deepEqual(parseDob("14/13/1995", NOW), { ok: false, reason: "invalid" });
  assert.deepEqual(parseDob("14/03/1850", NOW), { ok: false, reason: "invalid" });
});

test("onboarding: an Ethiopian calendar date is converted", () => {
  assert.equal(ethiopianToIso(2016, 1, 1), "2023-09-12");
  assert.equal(ethiopianToIso(2000, 1, 1), "2007-09-12");
  assert.equal(ethiopianToIso(2015, 13, 6), "2023-09-11");
  assert.equal(ethiopianToIso(2016, 13, 6), null);
  assert.equal(ethiopianToIso(2016, 2, 31), null);
  assert.deepEqual(parseDob("14/07/1987", NOW, "ethiopian"), { ok: true, iso: "1995-03-23" });
  assert.deepEqual(parseDob("30/02/1987", NOW, "ethiopian"), { ok: true, iso: "1994-11-09" });
});

test("onboarding: a child's Ethiopian birth year is not mistaken for an adult's", () => {
  // Born 2005 E.C. (about 13 years old). Read as European it would look 21.
  assert.deepEqual(parseDob("01/01/2005", NOW, "ethiopian"), { ok: false, reason: "under18" });
  // 21 Nov 2026 is 12 Hidar 2019; eighteen years earlier is 12 Hidar 2001.
  assert.deepEqual(parseDob("12/03/2001", NOW, "ethiopian"), { ok: true, iso: "2008-11-21" });
  assert.deepEqual(parseDob("13/03/2001", NOW, "ethiopian"), { ok: false, reason: "under18" });
});

test("onboarding: words without a number are a question", () => {
  assert.equal(isSignupQuestion("how do I deposit?"), true);
  assert.equal(isSignupQuestion("14/03/1995"), false);
});

test("onboarding: the page to open after sign-up must stay on our own site", () => {
  assert.equal(safeNextPath("/dashboard?round=5&new=1#slip"), "/dashboard?round=5&new=1#slip");
  assert.equal(safeNextPath("//evil.com"), null);
  assert.equal(safeNextPath("https://evil.com"), null);
  assert.equal(safeNextPath(null), null);
});
