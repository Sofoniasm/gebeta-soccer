import { test } from "node:test";
import assert from "node:assert/strict";
import { createNowPaymentsInvoice, defaultPayCoin } from "../lib/nowpayments";

const ok = { id: "123", invoice_url: "https://nowpayments.io/payment?iid=123" };

function stubFetch(answers: Array<{ status: number; body: unknown }>) {
  const sent: Array<Record<string, unknown>> = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (_u: unknown, init?: { body?: string }) => {
    sent.push(JSON.parse(String(init?.body)));
    const a = answers[Math.min(sent.length - 1, answers.length - 1)];
    return new Response(JSON.stringify(a.body), { status: a.status });
  }) as typeof fetch;
  return { sent, restore: () => (globalThis.fetch = real) };
}

test("invoice: starts on USDT TRON, not Bitcoin (BTC minimum is above a 5-Unit purchase)", async () => {
  process.env.NOWPAYMENTS_API_KEY = "k";
  delete process.env.NOWPAYMENTS_DEFAULT_COIN;
  assert.equal(defaultPayCoin(), "usdttrc20");
  const f = stubFetch([{ status: 200, body: ok }]);
  try {
    const r = await createNowPaymentsInvoice({ amountUsd: 7.5, orderId: "o1", description: "d" });
    assert.equal(r.id, "123");
    assert.equal(f.sent.length, 1);
    assert.equal(f.sent[0].pay_currency, "usdttrc20");
  } finally {
    f.restore();
  }
});

test("invoice: if the preselected coin is refused, a plain invoice is made instead", async () => {
  process.env.NOWPAYMENTS_API_KEY = "k";
  const f = stubFetch([{ status: 400, body: { message: "bad coin" } }, { status: 200, body: ok }]);
  try {
    const r = await createNowPaymentsInvoice({ amountUsd: 7.5, orderId: "o2", description: "d" });
    assert.equal(r.id, "123");
    assert.equal(f.sent.length, 2);
    assert.equal("pay_currency" in f.sent[1], false);
  } finally {
    f.restore();
  }
});

test("invoice: NOWPAYMENTS_DEFAULT_COIN=none leaves the choice to the page", async () => {
  process.env.NOWPAYMENTS_API_KEY = "k";
  process.env.NOWPAYMENTS_DEFAULT_COIN = "none";
  const f = stubFetch([{ status: 200, body: ok }]);
  try {
    await createNowPaymentsInvoice({ amountUsd: 7.5, orderId: "o3", description: "d" });
    assert.equal("pay_currency" in f.sent[0], false);
  } finally {
    f.restore();
    delete process.env.NOWPAYMENTS_DEFAULT_COIN;
  }
});
