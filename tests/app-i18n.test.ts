import { test } from "node:test";
import assert from "node:assert/strict";
import { AM, translate } from "../lib/i18n/app";

const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("every Amharic sentence is Amharic and keeps the same {values}", () => {
  for (const [en, am] of Object.entries(AM)) {
    assert.match(am, /[ሀ-፿]/, `not Amharic: ${en}`);
    assert.deepEqual(names(am), names(en), `values differ: ${en}`);
  }
});

test("values are filled in; English and missing sentences stay as written", () => {
  assert.equal(translate("am", "{n} hours", { n: 24 }), "24 ሰዓት");
  assert.equal(translate("en", "{n} hours", { n: 24 }), "24 hours");
  assert.equal(translate("am", "Something not translated yet"), "Something not translated yet");
});
