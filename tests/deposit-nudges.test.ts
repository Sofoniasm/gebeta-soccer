import { test } from "node:test";
import assert from "node:assert/strict";
import { isNudgeHour } from "../lib/deposit-nudges";
import { BOT_TEXT } from "../lib/i18n/bot";

const at = (utcHour: number) => Date.UTC(2026, 11, 9, utcHour, 0, 0);

test("the weekly reminder is only sent in the daytime in Addis (09:00-20:00)", () => {
  assert.equal(isNudgeHour(at(5)), false); // 08:00 Addis
  assert.equal(isNudgeHour(at(6)), true); // 09:00
  assert.equal(isNudgeHour(at(16)), true); // 19:00
  assert.equal(isNudgeHour(at(17)), false); // 20:00
  assert.equal(isNudgeHour(at(22)), false); // 01:00 night
});

test("the reminder has the payment details, the minimum and how to stop, in both languages", () => {
  for (const lang of ["en", "am"] as const) {
    const text = BOT_TEXT[lang].depositNudge("+251900000000", "1000123456789", "Abebe K.");
    assert.ok(text.includes("+251900000000") && text.includes("1000123456789") && text.includes("Abebe K."));
    assert.match(text, /1,000/);
    assert.match(text, /\/stop/);
    assert.ok(!BOT_TEXT[lang].depositNudge("a", "b", "").includes("undefined"));
    assert.ok(BOT_TEXT[lang].nudgeStopped.length > 10);
  }
});
