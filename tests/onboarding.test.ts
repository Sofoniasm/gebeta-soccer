import { test } from "node:test";
import assert from "node:assert/strict";
import { ageAnswer, isSignupQuestion, safeNextPath } from "../lib/onboarding";
import { BOT_TEXT } from "../lib/i18n/bot";
import { ADULT_NO_DATE, dobError } from "../lib/age";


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

test("the two age buttons are understood in both languages", () => {
  for (const lang of ["en", "am"] as const) {
    assert.equal(ageAnswer(BOT_TEXT[lang].adultButton), "adult");
    assert.equal(ageAnswer(BOT_TEXT[lang].minorButton), "minor");
    // The labels contain "18", so they are never mistaken for a question to the assistant.
    assert.equal(isSignupQuestion(BOT_TEXT[lang].adultButton), false);
    assert.equal(isSignupQuestion(BOT_TEXT[lang].minorButton), false);
  }
  assert.equal(ageAnswer("14/03/1995"), null);
  assert.equal(ageAnswer("yes"), null);
});

test("an adult who gave no date is still accepted as an adult", () => {
  assert.equal(dobError(ADULT_NO_DATE), null);
});
