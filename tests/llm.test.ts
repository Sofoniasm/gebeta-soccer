import { test } from "node:test";
import assert from "node:assert/strict";
import { geminiBody, geminiText, llmProvider } from "../lib/llm";
import { kbAnswer, kbMatches } from "../lib/kb-answer";

test("provider: Gemini first, Claude only as an option, none without keys", () => {
  assert.equal(llmProvider({}), null);
  assert.equal(llmProvider({ GEMINI_API_KEY: "g" }), "gemini");
  assert.equal(llmProvider({ ANTHROPIC_API_KEY: "a" }), "anthropic");
  assert.equal(llmProvider({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a" }), "gemini");
  assert.equal(llmProvider({ GEMINI_API_KEY: "g", ANTHROPIC_API_KEY: "a", AI_PROVIDER: "anthropic" }), "anthropic");
  // Asking for a provider without its key falls back to the one that has a key.
  assert.equal(llmProvider({ ANTHROPIC_API_KEY: "a", AI_PROVIDER: "gemini" }), "anthropic");
});

test("Gemini body: system prompt apart, assistant turns become 'model'", () => {
  const b = geminiBody({ system: "S", messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "hello" }, { role: "user", content: "q" }], maxTokens: 700 });
  assert.deepEqual(b.systemInstruction, { parts: [{ text: "S" }] });
  assert.deepEqual(b.contents.map((c) => c.role), ["user", "model", "user"]);
  assert.ok(b.generationConfig.maxOutputTokens >= 2048);
});

test("Gemini reply: text without thoughts, clear errors otherwise", () => {
  assert.equal(geminiText({ candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: "Answer" }] } }] }), "Answer");
  assert.throws(() => geminiText({ error: { message: "API key not valid" } }), /API key not valid/);
  assert.throws(() => geminiText({ candidates: [{ finishReason: "SAFETY" }] }), /SAFETY/);
  assert.throws(() => geminiText({}), /empty AI reply/);
});

test("guide backup answers common questions in English and Amharic", () => {
  assert.match(kbMatches("How do I withdraw my money?").join(" "), /Withdraw/);
  assert.match(kbMatches("how do I deposit / top up").join(" "), /Deposit/);
  assert.match(kbMatches("when does the round lock?").join(" "), /lock/);
  assert.match(kbMatches("ገንዘብ ማውጣት እንዴት ነው").join(" "), /Withdraw/);
  assert.match(kbMatches("What is the weekend round?").join(" "), /Weekend/);
  const r = kbAnswer("how do I withdraw", "en", "https://t.me/support");
  assert.ok(r && r.includes("https://t.me/support"));
  assert.equal(kbAnswer("xyzzy plugh", "en", "s"), null);
});

test("guide knows HOW to play leagues, challenges, outside Ethiopia and sales (12 Dec QA)", () => {
  const league = kbMatches("how can I play a league", undefined, 4).join(" ");
  assert.match(league, /Create a league/);
  assert.match(kbMatches("how do I join a league", undefined, 4).join(" "), /Slip #1/);
  assert.match(kbMatches("what happens if I am alone in a paid league", undefined, 4).join(" "), /refunded/);
  assert.match(kbMatches("how do I create a challenge", undefined, 4).join(" "), /New challenge/);
  assert.match(kbMatches("how do I invite a friend by phone number to a challenge", undefined, 4).join(" "), /phone number/);
  assert.match(kbMatches("can I play from outside Ethiopia and pay with crypto", undefined, 4).join(" "), /Outside Ethiopia plays in dollars and pays with crypto/);
  assert.match(kbMatches("how does a sales person collector deposit work", undefined, 4).join(" "), /batch/);
  assert.match(kbMatches("how do I apply to become a sales person", undefined, 4).join(" "), /Apply/);
  assert.match(kbMatches("sales person commission on a deposit", undefined, 4).join(" "), /FIRST deposit/);
  assert.match(kbMatches("ሊግ እንዴት መጫወት እችላለሁ", undefined, 4).join(" "), /league/i);
});

test("guide knows how to play the 1 vs 1 games, Royale, Survivor and Premium", () => {
  assert.match(kbMatches("how do I play gebeta", undefined, 4).join(" "), /How to play Gebeta/);
  assert.match(kbMatches("how do I play dama", undefined, 4).join(" "), /How to play Dama/);
  assert.match(kbMatches("how do I play chess", undefined, 4).join(" "), /How to play Chess/);
  assert.match(kbMatches("how do I play quiz royale", undefined, 4).join(" "), /How to play Quiz Royale/);
  assert.match(kbMatches("how do I play survivor", undefined, 4).join(" "), /How to play Survivor/);
  assert.match(kbMatches("how do I get premium", undefined, 4).join(" "), /How to get Premium/);
});

test("chat replies are plain text and the guide says crypto/USDC is supported abroad", async () => {
  const { plainText } = await import("../lib/assistant-prompt");
  assert.equal(plainText("Go to **Challenges**, send `/dama`.\n* one\n* two"), "Go to Challenges, send /dama.\n• one\n• two");
  assert.match(kbMatches("can I pay with crypto usdc from abroad", undefined, 4).join(" "), /USDC/);
});

test("guide walks a person through login problems step by step", () => {
  assert.match(kbMatches("I can't log in", undefined, 4).join(" "), /18 or older/);
  assert.match(kbMatches("I forgot my password and the code does not arrive", undefined, 4).join(" "), /6-digit code/);
  assert.match(kbMatches("my account is locked out", undefined, 4).join(" "), /support/i);
});
