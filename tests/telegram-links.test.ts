import { test } from "node:test";
import assert from "node:assert/strict";
import { telegramStartLinks } from "../lib/telegram";

test("verify page: app link opens Telegram on the bot, web link is the fallback", () => {
  const l = telegramStartLinks("GebetaSoccerbot", "abc123");
  assert.equal(l.app, "tg://resolve?domain=GebetaSoccerbot&start=abc123");
  assert.equal(l.web, "https://t.me/GebetaSoccerbot?start=abc123");
  assert.equal(telegramStartLinks("@GebetaSoccerbot", "x").web, "https://t.me/GebetaSoccerbot?start=x");
});
