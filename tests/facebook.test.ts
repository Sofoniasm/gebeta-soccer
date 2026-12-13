import test from "node:test";
import assert from "node:assert/strict";
import { facebookEnabled, facebookText, postToFacebookPage } from "../lib/facebook";
import { buildRoundAnnouncement, buildWinnersPost } from "../lib/channel-post";

test("facebookText: strips HTML and drops the entry-fee line", () => {
  const post = buildRoundAnnouncement({ roundId: 5, name: "Champions League", slot: null, matchCount: 4, lockAt: "2026-12-12T17:30:00Z", feeUnits: 1, siteUrl: "https://x.test" });
  const text = facebookText(post.text);
  assert.ok(!text.includes("<"));
  assert.ok(!text.includes("🎟"));
  assert.ok(text.includes("4"));
});

test("facebookText: winners keep medal and username but no amounts", () => {
  const post = buildWinnersPost({ roundName: "Champions League", winners: [{ username: "abel", units: 12, rank: 1 }], poolUnits: 30, players: 5, siteUrl: "https://x.test" });
  assert.ok(post);
  const text = facebookText(post!.text);
  assert.ok(text.includes("🥇 abel"));
  assert.ok(!text.includes("💰"));
  assert.ok(!/Unit|ዩኒት|ብር/.test(text.split("\n").find((l) => l.startsWith("🥇")) ?? ""));
});

test("facebookText: decodes entities", () => {
  assert.equal(facebookText("<b>A &amp; B</b>"), "A & B");
});

test("postToFacebookPage: skipped without env, never throws", async () => {
  delete process.env.FACEBOOK_PAGE_TOKEN;
  assert.equal(facebookEnabled(), false);
  assert.deepEqual(await postToFacebookPage("hi"), { ok: false, skipped: true });
});

test("postToFacebookPage: checks it is a Page, then posts with the token in the body", async () => {
  process.env.FACEBOOK_PAGE_TOKEN = "secret-token";
  const real = globalThis.fetch;
  let feedUrl = "";
  let body = "";
  globalThis.fetch = (async (u: string, init?: { body?: URLSearchParams }) => {
    if (u.includes("/me?fields")) return new Response(JSON.stringify({ id: "1", name: "Gebeta Soccer", category: "Sports" }), { status: 200 });
    feedUrl = u;
    body = String(init?.body);
    return new Response(JSON.stringify({ id: "1_2" }), { status: 200 });
  }) as unknown as typeof fetch;
  try {
    const res = await postToFacebookPage("<b>Hello</b>", "https://x.test");
    assert.deepEqual(res, { ok: true, id: "1_2" });
    assert.ok(feedUrl.endsWith("/me/feed"));
    assert.ok(!feedUrl.includes("secret-token"));
    assert.ok(body.includes("access_token=secret-token"));
  } finally {
    globalThis.fetch = real;
    delete process.env.FACEBOOK_PAGE_TOKEN;
  }
});

test("postToFacebookPage: refuses a personal token and posts nothing", async () => {
  process.env.FACEBOOK_PAGE_TOKEN = "personal";
  const real = globalThis.fetch;
  let posted = false;
  globalThis.fetch = (async (u: string) => {
    if (u.endsWith("/me/feed")) posted = true;
    return new Response(JSON.stringify({ id: "9", name: "Someone" }), { status: 200 });
  }) as unknown as typeof fetch;
  try {
    const res = await postToFacebookPage("hi");
    assert.equal(res.ok, false);
    assert.equal(posted, false);
  } finally {
    globalThis.fetch = real;
    delete process.env.FACEBOOK_PAGE_TOKEN;
  }
});

test("checkFacebookPage: ok for the Page token, refuses a personal token", async () => {
  const { checkFacebookPage } = await import("../lib/facebook");
  process.env.FACEBOOK_PAGE_TOKEN = "t";
  const real = globalThis.fetch;
  try {
    globalThis.fetch = (async () => new Response(JSON.stringify({ id: "123", name: "Gebeta Soccer", category: "Sports" }), { status: 200 })) as unknown as typeof fetch;
    assert.equal((await checkFacebookPage()).ok, true);
    globalThis.fetch = (async () => new Response(JSON.stringify({ id: "999", name: "Someone" }), { status: 200 })) as unknown as typeof fetch;
    const bad = await checkFacebookPage();
    assert.equal(bad.ok, false);
    assert.match(bad.message, /not to a Page/);
    globalThis.fetch = (async () => new Response(JSON.stringify({ error: { message: "Invalid OAuth access token" } }), { status: 400 })) as unknown as typeof fetch;
    assert.match((await checkFacebookPage()).message, /Invalid OAuth/);
  } finally {
    globalThis.fetch = real;
    delete process.env.FACEBOOK_PAGE_ID;
    delete process.env.FACEBOOK_PAGE_TOKEN;
  }
});
