import test from "node:test";
import assert from "node:assert/strict";
import { batchBadge } from "../lib/batch-status";

test("batch badges: pending, fully, partially approved, rejected", () => {
  assert.equal(batchBadge("submitted", []).label, "Pending admin");
  assert.equal(batchBadge("approved", [{ status: "credited" }, { status: "credited" }]).label, "Fully approved");
  assert.equal(batchBadge("approved", [{ status: "credited" }, { status: "skipped" }]).label, "Partially approved");
  assert.equal(batchBadge("rejected", []).label, "Rejected");
});
