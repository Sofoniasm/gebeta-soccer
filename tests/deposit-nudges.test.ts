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

test("the reminder names the admin to contact, has no phone or bank numbers, the minimum and how to stop, in both languages", () => {
  for (const lang of ["en", "am"] as const) {
    const text = BOT_TEXT[lang].depositNudge("@sofoniasmengistu");
    assert.ok(text.includes("@sofoniasmengistu"));
    assert.ok(!/\+?\d{9,}/.test(text.replace(/[,\s]/g, "")), "no phone or account numbers in the reminder");
    assert.match(text, /1,000/);
    assert.match(text, /\/stop/);
    assert.ok(!BOT_TEXT[lang].depositNudge().includes("undefined"));
    assert.ok(BOT_TEXT[lang].depositNudge().includes("@sofoniasmengistu")); // default handle
    assert.ok(BOT_TEXT[lang].nudgeStopped.length > 10);
  }
});
