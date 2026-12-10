import test from "node:test";
import assert from "node:assert/strict";
import { usdText } from "../lib/usd-text";

test("birr amounts in messages become dollars", () => {
  assert.equal(usdText("+5 Units (1,000 ETB): Deposit.", 1.5), "+5 Units ($7.50): Deposit.");
  assert.equal(usdText("🎁 Abebe sent you 400 ETB", 1.67), "🎁 Abebe sent you $3.34");
  assert.equal(usdText("5 ዩኒት (1,000 ብር) ተጨምሯል", 1.5), "5 ዩኒት ($7.50) ተጨምሯል");
  assert.equal(usdText("No money here", 1.5), "No money here");
});

import { buildWinnersPost } from "../lib/channel-post";

test("an abroad round's winners post is English and in dollars", () => {
  const p = buildWinnersPost({ roundName: "Weekend", winners: [{ username: "sam", units: 10, rank: 1 }], poolUnits: 40, players: 8, siteUrl: "https://gebetasoccer.com", usdPerUnit: 1.5 });
  assert.ok(p);
  assert.match(p!.text, /won .*\$15\.00/);
  assert.match(p!.text, /Pool: .*\$60\.00/);
  assert.ok(!/ETB|ብር/.test(p!.text));
});
