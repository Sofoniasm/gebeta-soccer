"use client";

import { useActionState, useEffect, useState } from "react";
import { requestUsdtWithdrawal, requestWithdrawal, startCryptoDeposit, type CryptoState, type FormState } from "./actions";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SpinnerIcon } from "@/components/icons";
import { useT } from "@/components/LangProvider";

export function WithdrawForm({ defaultPhone, maxUnits, locked = false }: { defaultPhone: string; maxUnits: number; locked?: boolean }) {
  // maxUnits = balance minus what must stay (1 Unit, or the Units from a friend not played yet)
  const [state, action, pending] = useActionState<FormState, FormData>(requestWithdrawal, undefined);
  const [units, setUnits] = useState(maxUnits >= 1 ? "1" : "");
  const tr = useT();
  const canWithdraw = maxUnits >= 1;
  const etb = Number(units) > 0 ? (Number(units) * 200).toLocaleString("en-US") : "0";
  return (
    <form action={action} className="space-y-3">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{tr(state.message)}</Banner>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Units to withdraw (1 unit = 200 ETB)")}</span>
          <div className="flex gap-2">
            <input
              name="units"
              type="number"
              min={1}
              max={Math.max(1, maxUnits)}
              step="0.5"
              value={units}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUnits(e.target.value)}
              required
              className={inputClass}
            />
            <button
              type="button"
              disabled={!canWithdraw}
              onClick={() => setUnits(String(maxUnits))}
              className="shrink-0 rounded-full border border-white/15 px-3 text-xs font-bold uppercase tracking-wider text-mist hover:border-lilac hover:text-white disabled:opacity-40"
            >
              {tr("Max")}
            </button>
          </div>
          <span className="block text-xs text-mist">= {tr("{amount} ETB", { amount: etb })}</span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Your phone number")}</span>
          <input name="phone" type="tel" inputMode="tel" defaultValue={defaultPhone} required className={inputClass} />
        </label>
      </div>
      <button disabled={pending || !canWithdraw} className={`${primaryButtonClass} sm:w-auto`}>
        {pending && <SpinnerIcon size={16} />} {tr("Request withdrawal")}
      </button>
      <p className="text-xs text-mist">
        {canWithdraw
          ? tr("You can withdraw up to {units} Units ({amount} ETB). 1 Unit (200 ETB) always stays in your account to keep it open.", { units: maxUnits.toLocaleString("en-US"), amount: (maxUnits * 200).toLocaleString("en-US") })
          : locked
            ? tr("Play your Units first, then you can withdraw.")
            : tr("You need more than 1 Unit to withdraw — 1 Unit (200 ETB) always stays in your account.")}
      </p>
    </form>
  );
}

/** Pay with crypto (NOWPayments): pick Units, then go to NOWPayments' page, where the player picks the coin. */
export function CryptoDepositForm({ usdPerUnit, min, max, provider = "nowpayments" }: { usdPerUnit: number; min: number; max: number; provider?: "nowpayments" | "aurapay" }) {
  const [state, action, pending] = useActionState<CryptoState, FormData>(startCryptoDeposit, undefined);
  const [units, setUnits] = useState(String(min));
  const tr = useT();
  useEffect(() => {
    if (!state?.ok || !state.url) return;
    // Inside the Telegram Mini App open the payment page with Telegram's own link opener.
    const tg = (window as unknown as { Telegram?: { WebApp?: { openLink?: (u: string) => void } } }).Telegram?.WebApp;
    if (provider === "aurapay" && tg?.openLink) tg.openLink(state.url);
    else window.location.href = state.url;
  }, [state]);
  const n = Number(units);
  const usd = n > 0 ? Math.ceil(Math.round(n * usdPerUnit * 10000) / 100) / 100 : 0;
  const going = pending || Boolean(state?.ok && state.url);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="provider" value={provider} />
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{tr(state.message)}</Banner>}
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-mist">{tr("Units to add ({min}–{max})", { min, max })}</span>
        <input
          name="units"
          type="number"
          min={min}
          max={max}
          step="0.5"
          value={units}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUnits(e.target.value)}
          required
          className={inputClass}
        />
        <span className="block text-xs text-mist">
          {tr("Price:")} <b className="text-white">${usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}</b> · 1 Unit = ${usdPerUnit} · {tr("network fees are added on the payment page")}
        </span>
      </label>
      <button disabled={going} className={`${primaryButtonClass} sm:w-auto`}>
        {going && <SpinnerIcon size={16} />} {provider === "aurapay" ? tr("Pay with TON / USDT (AuraPay)") : tr("Pay with crypto")}
      </button>
      <p className="text-xs text-mist">
        {provider === "aurapay"
          ? tr("You pay with TON or USDT on the TON network on the next page. Pay within the time shown there. Your Units are added automatically once the payment is confirmed on the blockchain.")
          : tr("You choose the coin (USDT TRC-20, TON, BTC, ETH…) on the next page. Pay within the time shown there. Your Units are added automatically once the payment is confirmed on the blockchain.")}
      </p>
    </form>
  );
}

/** Abroad players: ask for a USDT payout (TRC-20 or TON). The admin sends it by hand. */
export function UsdtWithdrawForm({ maxUnits, usdPerUnit }: { maxUnits: number; usdPerUnit: number }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestUsdtWithdrawal, undefined);
  const [units, setUnits] = useState(maxUnits >= 3 ? "3" : "");
  const tr = useT();
  const canWithdraw = maxUnits >= 3;
  const usd = Number(units) > 0 ? (Math.floor(Number(units) * usdPerUnit * 100) / 100).toFixed(2) : "0.00";
  return (
    <form action={action} className="space-y-3">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{tr(state.message)}</Banner>}
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-mist">{tr("Units to withdraw")}</span>
        <div className="flex gap-2">
          <input name="units" type="number" min={3} max={Math.max(3, maxUnits)} step="0.5" value={units} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUnits(e.target.value)} required className={inputClass} />
          <button type="button" disabled={!canWithdraw} onClick={() => setUnits(String(maxUnits))} className="shrink-0 rounded-full border border-white/15 px-3 text-xs font-bold uppercase tracking-wider text-mist hover:border-lilac hover:text-white disabled:opacity-40">
            {tr("Max")}
          </button>
        </div>
        <span className="block text-xs text-mist">≈ ${usd} USDT</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Network")}</span>
          <select name="network" defaultValue="TRC20" className={inputClass}>
            <option value="TRC20">USDT · TRC-20 (TRON)</option>
            <option value="TON">USDT · TON</option>
          </select>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Your USDT address")}</span>
          <input name="address" required autoComplete="off" spellCheck={false} placeholder="T…" className={inputClass} />
        </label>
      </div>
      <button disabled={pending || !canWithdraw} className={`${primaryButtonClass} sm:w-auto`}>
        {pending && <SpinnerIcon size={16} />} {tr("Request withdrawal")}
      </button>
      <p className="text-xs text-mist">
        {canWithdraw
          ? tr("Minimum 3 Units. 1 Unit always stays in your account. Check the address and network carefully: crypto sent to a wrong address cannot be recovered. A small network fee may be deducted.")
          : tr("You need at least 4 Units to withdraw (3 Units minimum, and 1 Unit always stays in your account).")}
      </p>
    </form>
  );
}

/** Agent deposit still locked: take money out early with a 6% fee. The locked buffer and 1 Unit stay. */
export function EarlyExitForm({ defaultPhone, maxUnits, fee, blockedUntil }: { defaultPhone: string; maxUnits: number; fee: number; blockedUntil?: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(requestWithdrawal, undefined);
  const [units, setUnits] = useState(maxUnits >= 1 ? String(maxUnits) : "");
  const tr = useT();
  const canWithdraw = maxUnits >= 1 && !blockedUntil;
  const n = Number(units) > 0 ? Number(units) : 0;
  const feeUnits = Math.round(n * fee * 100) / 100;
  const net = Math.max(0, n - feeUnits);
  return (
    <form action={action} className="space-y-3 rounded-2xl border border-white/10 bg-ink/50 p-4">
      <input type="hidden" name="early" value="1" />
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{tr(state.message)}</Banner>}
      <p className="text-sm font-semibold text-white">{tr("Need your money before the lock ends? Withdraw early with a {pct}% fee.", { pct: Math.round(fee * 100) })}</p>
      {blockedUntil && (
        <Banner kind="error">{tr("You already withdrew early in the last 7 days. You can do it again from {date}.", { date: blockedUntil })}</Banner>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Units to withdraw (1 unit = 200 ETB)")}</span>
          <input name="units" type="number" min={1} max={Math.max(1, maxUnits)} step="0.5" value={units} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setUnits(e.target.value)} required className={inputClass} />
          <span className="block text-xs text-mist">
            {tr("Fee {fee} Units. You receive {net} Units = {amount} ETB.", { fee: feeUnits.toLocaleString("en-US"), net: net.toLocaleString("en-US"), amount: (net * 200).toLocaleString("en-US") })}
          </span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Your phone number")}</span>
          <input name="phone" type="tel" inputMode="tel" defaultValue={defaultPhone} required className={inputClass} />
        </label>
      </div>
      <button disabled={pending || !canWithdraw} className={`${secondaryButtonClass} sm:w-auto`}>
        {pending && <SpinnerIcon size={16} />} {tr("Withdraw early")}
      </button>
      <p className="text-xs text-mist">
        {canWithdraw ? tr("You can take out up to {units} Units early.", { units: maxUnits.toLocaleString("en-US") }) : blockedUntil ? tr("One early withdrawal every 7 days.") : tr("Nothing can be taken out early yet: the locked part and 1 Unit always stay.")}
      </p>
    </form>
  );
}
