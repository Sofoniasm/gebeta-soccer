import test from "node:test";
import assert from "node:assert/strict";
import { pickBotLang } from "../lib/i18n/languages";

test("the bot language follows Telegram's language first, then the country, then English", () => {
  assert.equal(pickBotLang({ telegramLang: "en", country: "IT" }), "en");
  assert.equal(pickBotLang({ telegramLang: "am", country: "IT" }), "am"); // Amharic speakers abroad
  assert.equal(pickBotLang({ telegramLang: "it", country: "IT" }), "en"); // Italian is not offered yet
  assert.equal(pickBotLang({ telegramLang: "pt-BR", country: "BR" }), "en");
  assert.equal(pickBotLang({ telegramLang: "de", country: "ET" }), "am"); // unknown Telegram language, Ethiopian number
  assert.equal(pickBotLang({}), "en");
  assert.equal(pickBotLang({ telegramLang: null, country: null }), "en");
});
