import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, normalizeTelegramContactPhone } from "../lib/phone";
import { countryForPhone, parseCountryList, phoneIsBlocked } from "../lib/countries";

test("normalizePhone keeps Ethiopian numbers and accepts international ones with +", () => {
  assert.equal(normalizePhone("0911 223 344"), "+251911223344");
  assert.equal(normalizePhone("+44 7700 900123"), "+447700900123");
  assert.equal(normalizePhone("0044 7700 900123"), "+447700900123");
  assert.equal(normalizePhone("+971 50 123 4567"), "+971501234567");
});

test("normalizePhone refuses numbers without a country code, usernames and fake Ethiopian numbers", () => {
  assert.equal(normalizePhone("7700900123"), null);
  assert.equal(normalizePhone("abebe_10"), null);
  assert.equal(normalizePhone("+251 123 456"), null);
  assert.equal(normalizePhone("+1234"), null);
});

test("blocked countries: by list and by calling code", () => {
  assert.deepEqual(parseCountryList("us, gb ; FR xx"), ["US", "GB", "FR"]);
  assert.equal(phoneIsBlocked("+447700900123", ["GB"]), true);
  assert.equal(phoneIsBlocked("+971501234567", ["GB", "US"]), false);
  assert.equal(phoneIsBlocked("+12025550123", ["US"]), true); // +1 is shared with Canada: blocked if either is
  assert.equal(phoneIsBlocked("+12025550123", []), false);
});

test("countryForPhone finds the country of a phone number, or null when it is not offered", () => {
  assert.equal(countryForPhone("+393513007601"), "IT");
  assert.equal(countryForPhone("+971501234567"), "AE");
  assert.equal(countryForPhone("+447700900123"), "GB");
  assert.equal(countryForPhone("+99999999999"), null);
});

test("a number shared in Telegram comes without the + and is still read (Italy was refused before)", () => {
  assert.equal(normalizeTelegramContactPhone("393513007601"), "+393513007601");
  assert.equal(normalizeTelegramContactPhone("+393513007601"), "+393513007601");
  assert.equal(normalizeTelegramContactPhone("251911223344"), "+251911223344");
  assert.equal(normalizeTelegramContactPhone("971501234567"), "+971501234567");
  assert.equal(normalizeTelegramContactPhone(""), null);
});
