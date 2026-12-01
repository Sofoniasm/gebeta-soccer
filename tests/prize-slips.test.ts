import { test } from "node:test";
import assert from "node:assert/strict";
import { slipsForPrize } from "../lib/money";

test("the 1 million banner: 7,143 slips of 200 ETB are the first that reach it", () => {
  const n = slipsForPrize(1_000_000, 200, 70);
  assert.equal(n, 7143);
  assert.ok(200 + (n - 1) * 140 >= 1_000_000);
  assert.ok(200 + (n - 2) * 140 < 1_000_000);
});
