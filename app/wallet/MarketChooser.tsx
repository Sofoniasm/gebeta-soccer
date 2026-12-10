"use client";

import { useState, useTransition } from "react";
import { chooseMarket, type FormState } from "./actions";
import { Banner } from "@/components/ui";
import { useT } from "@/components/LangProvider";

/** Shown only on an untouched account: pick Ethiopia (birr, Telebirr/CBE) or abroad (dollars, crypto). */
export function MarketChooser({ market }: { market: "ETB" | "USD" }) {
  const tr = useT();
  const [result, setResult] = useState<FormState>();
  const [pending, start] = useTransition();
  const pick = (m: "ETB" | "USD") => start(async () => setResult(await chooseMarket(m)));
  const base = "flex-1 rounded-2xl border px-4 py-3 text-left text-sm transition disabled:opacity-60";
  const on = "border-lilac bg-lilac/10";
  const off = "border-white/10 bg-ink/50 hover:border-white/30";
  return (
    <section className="mb-5 rounded-[2rem] border border-white/5 bg-card/60 p-6">
      <h2 className="text-lg font-extrabold">{tr("Where are you playing from?")}</h2>
      <p className="mt-2 text-sm text-mist">{tr("Pick once, before you add money. Ethiopian and international players play in separate prize pools.")}</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <button type="button" disabled={pending} onClick={() => pick("ETB")} className={`${base} ${market === "ETB" ? on : off}`}>
          <b>🇪🇹 {tr("Ethiopia")}</b>
          <span className="mt-1 block text-mist">{tr("Birr. Pay with Telebirr or CBE.")}</span>
        </button>
        <button type="button" disabled={pending} onClick={() => pick("USD")} className={`${base} ${market === "USD" ? on : off}`}>
          <b>🌍 {tr("Outside Ethiopia")}</b>
          <span className="mt-1 block text-mist">{tr("Dollars. Pay with crypto (USDT, TON, BTC, ETH).")}</span>
        </button>
      </div>
      {result?.message && <div className="mt-4"><Banner kind={result.ok ? "success" : "error"}>{tr(result.message)}</Banner></div>}
    </section>
  );
}
