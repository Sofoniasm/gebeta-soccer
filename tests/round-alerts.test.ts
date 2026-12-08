import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChannelAlert, dueAlert, playerAlert } from "../lib/round-alerts";
import { translateNotification } from "../lib/i18n/notifications";
import { plainKeyboard } from "../lib/channel-post";

const LOCK = "2026-12-05T12:30:00Z"; // 15:30 in Addis
const at = (hoursFromLock: number) => Date.parse(LOCK) + hoursFromLock * 3600_000;
const none = { reminded_at: null, live_at: null };

test("round alerts: reminder in the last 3 hours, live after kickoff, nothing otherwise", () => {
  assert.equal(dueAlert(LOCK, at(-4), none), null);
  assert.equal(dueAlert(LOCK, at(-3), none), "reminder");
  assert.equal(dueAlert(LOCK, at(-0.1), none), "reminder");
  assert.equal(dueAlert(LOCK, at(0), none), "live");
  assert.equal(dueAlert(LOCK, at(6), none), "live");
  assert.equal(dueAlert(LOCK, at(7), none), null); // old news
});

test("round alerts: each one is sent only once", () => {
  assert.equal(dueAlert(LOCK, at(-1), { reminded_at: LOCK, live_at: null }), null);
  assert.equal(dueAlert(LOCK, at(1), { reminded_at: LOCK, live_at: null }), "live");
  assert.equal(dueAlert(LOCK, at(1), { reminded_at: null, live_at: LOCK }), null);
});

test("round alerts: channel posts name the round, escape it, and link to it", () => {
  const post = buildChannelAlert("reminder", { roundId: 7, name: "Weekend <10>", lockAt: LOCK, players: 0, siteUrl: "https://x.test/" });
  assert.ok(post.text.includes("Weekend &lt;10&gt;") && post.text.includes("15:30"));
  assert.ok(!post.text.includes("ተጫዋ"));
  assert.equal(plainKeyboard(post.reply_markup).inline_keyboard[0][0].url, "https://x.test/dashboard?round=7&new=1#slip");
  assert.ok(buildChannelAlert("live", { roundId: 7, name: "W", lockAt: LOCK, players: 3, siteUrl: "https://x.test" }).text.includes("3 ተጫዋቾች ገብተዋል"));
});

test("round alerts: the live post has a browser button and a Telegram button for that round", () => {
  const post = buildChannelAlert("live", { roundId: 7, name: "W", lockAt: LOCK, players: 1, siteUrl: "https://x.test", botUsername: "GebetaSoccerbot", miniAppName: "play" });
  const [browser, telegram] = post.reply_markup.inline_keyboard[0];
  assert.equal(browser.login_url?.url, "https://x.test/api/telegram/login?next=%2Fdashboard%3Fround%3D7");
  assert.equal(telegram.url, "https://t.me/GebetaSoccerbot/play?startapp=v_7");
});

test("round alerts: the player messages as really built are translated to Amharic", () => {
  for (const kind of ["reminder", "live"] as const) {
    const n = playerAlert(kind, { roundId: 7, name: "Weekend", lockAt: LOCK });
    const out = translateNotification(n.title, n.body, "am");
    assert.notEqual(out.title, n.title);
    assert.notEqual(out.body, n.body);
    assert.ok(!/(Sat|Dec|EAT)/.test(out.body!), out.body!);
  }
});
