import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDigestPost, digestPlayerNote, isDigestHour, pickDigest } from "../lib/daily-games";
import { hoursLeft, buildChannelAlert, playerAlert } from "../lib/round-alerts";
import { translateNotification } from "../lib/i18n/notifications";

const NOW = Date.parse("2026-12-18T06:00:00Z"); // 09:00 in Addis
const game = (hours: number, home = "Arsenal", away = "Chelsea", competition = "Premier League") => ({ kickoff_at: new Date(NOW + hours * 3600_000).toISOString(), competition, home_team: home, away_team: away });

test("the daily post goes out in the Addis daytime only", () => {
  assert.equal(isDigestHour(Date.parse("2026-12-18T04:00:00Z")), false); // 07:00
  assert.equal(isDigestHour(NOW), true);
  assert.equal(isDigestHour(Date.parse("2026-12-18T18:00:00Z")), false); // 21:00
});

test("one game is enough; games too soon or too far are left out", () => {
  assert.equal(pickDigest([], NOW).total, 0);
  assert.equal(pickDigest([game(0.2), game(30)], NOW).total, 0);
  const one = pickDigest([game(5)], NOW);
  assert.equal(one.total, 1);
  assert.equal(one.listed.length, 1);
});

test("at most five are listed, in kickoff order, and the rest are counted", () => {
  const all = Array.from({ length: 8 }, (_, i) => game(2 + i, `T${i}`, `U${i}`));
  const d = pickDigest(all, NOW);
  assert.equal(d.total, 8);
  assert.equal(d.listed.length, 5);
  assert.deepEqual([...d.listed].map((m) => m.kickoff_at), [...d.listed].map((m) => m.kickoff_at).sort());
  const post = buildDigestPost(d, { siteUrl: "https://x.test" });
  assert.ok(post.text.includes("8 ጨዋታዎች") && post.text.includes("ሌሎች 3"));
});

test("the post and the player message say what is on, escape names and are translated", () => {
  const d = pickDigest([game(5, "A<b>", "B&C")], NOW);
  const post = buildDigestPost(d, { siteUrl: "https://x.test", botUsername: "GebetaSoccerbot" });
  assert.ok(post.text.includes("1 ጨዋታ አለ") && post.text.includes("A&lt;b&gt; – B&amp;C"));
  assert.equal(post.reply_markup.inline_keyboard[0].length, 2);
  const n = digestPlayerNote(pickDigest([game(5)], NOW));
  const am = translateNotification(n.title, n.body, "am");
  assert.notEqual(am.title, n.title);
  assert.ok(/[ሀ-፿]/.test(am.body!) && !am.body!.includes("Make your picks"), am.body!);
});

test("the closing reminder says how many hours are left", () => {
  const lock = new Date(NOW + 2.2 * 3600_000).toISOString();
  assert.equal(hoursLeft(lock, NOW), 3);
  assert.equal(hoursLeft(new Date(NOW + 1.5 * 3600_000).toISOString(), NOW), 2);
  assert.equal(hoursLeft(new Date(NOW + 10 * 60_000).toISOString(), NOW), 1);
  assert.equal(hoursLeft(new Date(NOW + 9 * 3600_000).toISOString(), NOW), 3);
  const ch = buildChannelAlert("reminder", { roundId: 1, name: "W", lockAt: lock, players: 0, siteUrl: "https://x.test", hours: 2 });
  assert.ok(ch.text.includes("በ2 ሰዓት ውስጥ ይዘጋል"));
  const p = playerAlert("reminder", { roundId: 1, name: "W", lockAt: lock, hours: 1 });
  assert.ok(p.body.includes("in about 1 hour ("));
  assert.ok(/[ሀ-፿]/.test(translateNotification(p.title, p.body, "am").body!));
});
