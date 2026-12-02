import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { AUTH_PICTURES, pickAuthPicture } from "../lib/auth-pictures";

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
