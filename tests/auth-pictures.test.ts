import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { AUTH_PICTURES, nextPictureIndex, pickAuthPicture } from "../lib/auth-pictures";
import { AUTH_MESSAGES } from "../lib/auth-messages";

test("login pictures: every file exists and every one can be picked", () => {
  for (const p of AUTH_PICTURES) assert.ok(existsSync(`public${p.src}`), p.src);
  const seen = new Set<string>();
  for (let i = 0; i < AUTH_PICTURES.length; i++) seen.add(pickAuthPicture(() => i / AUTH_PICTURES.length).src);
  assert.equal(seen.size, AUTH_PICTURES.length);
});

test("login pictures: the extremes of the random number stay inside the list", () => {
  assert.equal(pickAuthPicture(() => 0).src, AUTH_PICTURES[0].src);
  assert.equal(pickAuthPicture(() => 0.999999).src, AUTH_PICTURES[AUTH_PICTURES.length - 1].src);
  assert.equal(pickAuthPicture(() => 1).src, AUTH_PICTURES[AUTH_PICTURES.length - 1].src);
});

test("login pictures: the browser never repeats the picture of the last visit", () => {
  const n = AUTH_PICTURES.length;
  for (let server = 0; server < n; server++) {
    for (let last = 0; last < n; last++) assert.notEqual(nextPictureIndex(n, server, last), last);
    assert.equal(nextPictureIndex(n, server, null), server); // first visit: the server's pick
  }
  assert.equal(nextPictureIndex(1, 0, 0), 0); // only one picture: nothing else to show
});

test("login messages: both languages say the same things, each with a headline and three points", () => {
  assert.equal(AUTH_MESSAGES.am.length, AUTH_MESSAGES.en.length);
  assert.ok(AUTH_MESSAGES.en.length >= 5);
  const ethiopic = /[\u1200-\u137F]/;
  for (const lang of ["en", "am"] as const) {
    for (const m of AUTH_MESSAGES[lang]) {
      assert.equal(m.points.length, 3);
      assert.ok(m.a.trim() && m.d.trim());
      const text = [m.a, m.b, m.c, m.d, ...m.points].join(" ");
      assert.equal(ethiopic.test(text), lang === "am", `${lang}: ${text}`);
    }
  }
});

test("login messages: amounts match the game rules (90% for games, 70% for rounds and leagues)", () => {
  const all = AUTH_MESSAGES.en.flatMap((m) => m.points).join(" ");
  assert.ok(!/\b(100|80|50)%/.test(all));
  for (const m of AUTH_MESSAGES.en) for (const p of m.points) for (const n of p.match(/\d+%/g) ?? []) assert.ok(n === "90%" || n === "70%", p);
});
