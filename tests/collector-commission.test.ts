import test from "node:test";
import assert from "node:assert/strict";
import { commissionMessage } from "../lib/collector-commission";

test("collector messages say what was paid or cancelled and why", () => {
  const paid = commissionMessage({ collector_id: "a", batch_id: 7, units: 0.18, status: "released" });
  assert.match(paid.body, /0\.18 Units/);
  assert.match(paid.body, /batch #7/);
  const lost = commissionMessage({ collector_id: "a", batch_id: 7, units: 1.5, status: "cancelled", early_pct: 55 });
  assert.match(lost.body, /55%/);
  assert.match(lost.body, /40%/);
});
