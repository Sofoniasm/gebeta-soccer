import assert from "node:assert/strict";
import { test } from "node:test";
import { payoutCurrency, payoutOutcome, totpCode } from "../lib/payout-rules";

// RFC 6238 test secret "12345678901234567890"
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

test("2FA code matches the RFC 6238 examples", () => {
  assert.equal(totpCode(SECRET, 59_000), "287082");
  assert.equal(totpCode(SECRET, 1_111_111_109_000), "081804");
  assert.equal(totpCode(SECRET.toLowerCase().replace(/(.{4})/g, "$1 "), 59_000), "287082");
  assert.throws(() => totpCode("not-base32!"));
});

test("only a finished payout counts as paid", () => {
  assert.equal(payoutOutcome("FINISHED"), "paid");
  assert.equal(payoutOutcome("failed"), "failed");
  assert.equal(payoutOutcome("REJECTED"), "failed");
  for (const s of ["CREATING", "WAITING", "PROCESSING", "SENDING", "", undefined]) assert.equal(payoutOutcome(s), "wait");
});

test("coin codes", () => {
  assert.equal(payoutCurrency("TRC20"), "usdttrc20");
  assert.equal(payoutCurrency("TON"), "usdtton");
});
