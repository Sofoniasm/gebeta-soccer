import { test } from "node:test";
import assert from "node:assert/strict";
import { inPlayerMoney } from "../lib/player-money";

const range = "Entry fee must be 5–50 Units (1,000–10,000 ETB).";

test("birr amounts stay as written for Ethiopian players", () => {
  assert.equal(inPlayerMoney(range), range);
});

test("a dollar player never reads ETB in a message", () => {
  const out = inPlayerMoney(range, 1.5);
  assert.doesNotMatch(out, /ETB/);
  assert.match(out, /\$7\.50.*\$75/);
  assert.match(inPlayerMoney("The smallest amount you can send is 1 Unit (200 ETB).", 1.5), /\(\$1\.50\)/);
});
