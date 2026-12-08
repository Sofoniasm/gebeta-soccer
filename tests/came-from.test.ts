import { test } from "node:test";
import assert from "node:assert/strict";
import { cameFrom } from "../lib/came-from";

const US = "www.gebetasoccer.com";

test("came from: the link's own tag wins, then the site that sent them", () => {
  assert.equal(cameFrom("?from=tiktok", "", US), "tiktok");
  assert.equal(cameFrom("?utm_source=Facebook", "https://www.google.com/", US), "facebook");
  assert.equal(cameFrom("", "https://www.tiktok.com/@someone", US), "tiktok");
  assert.equal(cameFrom("", "https://t.me/GebetaSoccerOfficial", US), "telegram");
  assert.equal(cameFrom("", "https://www.google.com.et/search", US), "google");
  assert.equal(cameFrom("", "https://www.shega.co/news", US), "shega.co");
});

test("came from: typing the address or moving inside the site is direct", () => {
  assert.equal(cameFrom("", "", US), "direct");
  assert.equal(cameFrom("", `https://${US}/dashboard`, US), "direct");
  assert.equal(cameFrom("?from=<script>", "", US), "script");
});
