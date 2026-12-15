import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCollectAmount } from "../lib/collect-amount";

test("bot collect: amount must be 1,000+ in steps of 50", () => {
  assert.equal(parseCollectAmount("1500"), 1500);
  assert.equal(parseCollectAmount("1,500 birr"), 1500);
  assert.equal(parseCollectAmount("2000 ETB"), 2000);
  assert.equal(parseCollectAmount("999"), null);
  assert.equal(parseCollectAmount("1025"), null);
  assert.equal(parseCollectAmount("abc"), null);
  assert.equal(parseCollectAmount("-1500"), null);
});
