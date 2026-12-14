import { test } from "node:test";
import assert from "node:assert/strict";
import { maskPhone } from "../lib/mask-phone";

test("a winner's number never shows in full", () => {
  assert.equal(maskPhone("+251911234523"), "0911••••23");
  assert.equal(maskPhone("0911234523"), "0911••••23");
  assert.equal(maskPhone("251911234523"), "0911••••23");
  const abroad = maskPhone("+393513007601");
  assert.match(abroad, /^\+3935•+01$/);
  assert.equal(maskPhone(null), "");
  assert.equal(maskPhone("123"), "");
});
