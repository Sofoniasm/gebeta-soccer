"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { findPlayer, recordDeposit, type DepositState, type LookupState } from "./actions";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SpinnerIcon, CheckIcon } from "@/components/icons";

/** "20 Nov, 10:03" in Ethiopian time. */
const eat = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const ETB_PER_UNIT = 200;
const MAX_DEPOSIT_UNITS = 50_000;
const QUICK = [1000, 5000, 10000, 100000, 1000000];

export function DepositForm({ player = "" }: { player?: string }) {
  const [lookup, lookupAction, looking] = useActionState<LookupState, FormData>(findPlayer, undefined);
  const [result, depositAction, saving] = useActionState<DepositState, FormData>(recordDeposit, undefined);
  const [etb, setEtb] = useState("");

  const noteRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);

  // After a successful deposit: clear the amount so the same deposit can't be
  // submitted twice by accident. The player card shows the new balance.
  useEffect(() => {
    setConfirming(false);
    if (result?.ok) {
      setEtb("");
      if (noteRef.current) noteRef.current.value = "";
    }
  }, [result]);

  // Picking a different player cancels a half-finished confirmation.
  useEffect(() => setConfirming(false), [lookup]);

  const units = Number(etb) > 0 ? Math.round((Number(etb) / ETB_PER_UNIT) * 100) / 100 : 0;
  const valid = units >= 5 && units <= MAX_DEPOSIT_UNITS;
  const p = lookup?.player;
  const balance = p && result?.ok && result.userId === p.id && result.newBalance !== undefined ? result.newBalance : p?.balance_units;

  return (
    <div className="space-y-5">
      {/* Step 1 — find player */}
      <form action={lookupAction} className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-widest text-lilac">1 · Find player</label>
        <div className="flex gap-2">
          <input name="identifier" required defaultValue={player} placeholder="Phone (0911…) or username" className={inputClass} autoComplete="off" />
          <button disabled={looking} className={`${secondaryButtonClass} shrink-0`}>
            {looking && <SpinnerIcon size={14} />} Find
          </button>
        </div>
        {lookup?.error && <Banner kind="error">{lookup.error}</Banner>}
      </form>

      {p && (
        <div className="flex items-center gap-3 rounded-2xl border border-lilac/30 bg-lilac/10 p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-lilac text-lg font-extrabold text-ink">
            {p.username.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-extrabold">{p.username}</p>
            <p className="text-xs text-mist">{p.phone_number ?? "no phone"}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-widest text-mist">Balance</p>
            <p className="font-extrabold">{balance} Units</p>
          </div>
        </div>
      )}
      {p && (p.limit_units !== null || p.on_break_until) && (
        <div className="rounded-2xl border border-amber-200/30 bg-amber-200/10 p-3 text-sm text-amber-50">
          {p.limit_units !== null && (
            <p>
              Weekly deposit limit set by the player: <b>{(p.limit_units * ETB_PER_UNIT).toLocaleString("en-US")} ETB</b>. Left this week:{" "}
              <b>{((p.limit_left ?? 0) * ETB_PER_UNIT).toLocaleString("en-US")} ETB</b>.
            </p>
          )}
          {p.limit_units !== null && p.next_deposit_at && (
            <p className="mt-1">
              Next deposit possible from <b>{eat(p.next_deposit_at)}</b> EAT
              {p.left_at_next !== null ? <> (up to <b>{(p.left_at_next * ETB_PER_UNIT).toLocaleString("en-US")} ETB</b> then)</> : <> (no limit then)</>}.
            </p>
          )}
          {p.limit_units !== null && p.full_room_at && (
            <p className="mt-1">
              Full {(p.limit_units * ETB_PER_UNIT).toLocaleString("en-US")} ETB free again from <b>{eat(p.full_room_at)}</b> EAT.
            </p>
          )}
          {p.pending_limit_at && (
            <p className="mt-1">
              The player asked to {p.pending_limit_units === null ? <b>remove the limit</b> : <>raise it to <b>{(p.pending_limit_units * ETB_PER_UNIT).toLocaleString("en-US")} ETB</b></>}; that applies from{" "}
              <b>{eat(p.pending_limit_at)}</b> EAT (a looser limit always waits 7 days).
            </p>
          )}
          {p.on_break_until && (
            <p className="mt-1">
              Taking a break until <b>{new Date(p.on_break_until).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</b>. They can&apos;t bet until then; withdrawals still work.
            </p>
          )}
        </div>
      )}

      {/* Step 2 — amount */}
      {p && (
        <form
          action={depositAction}
          className="space-y-3"
        >
          <input type="hidden" name="userId" value={p.id} />
          <label className="text-xs font-bold uppercase tracking-widest text-lilac">2 · Amount received (ETB)</label>
          <input
            name="etb"
            type="number"
            inputMode="numeric"
            min={1000}
            max={MAX_DEPOSIT_UNITS * ETB_PER_UNIT}
            step={100}
            required
            value={etb}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              setEtb(e.target.value);
              setConfirming(false);
            }}
            placeholder="e.g. 5000"
            className={`${inputClass} text-2xl font-extrabold`}
          />
          <div className="flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button
                type="button"
                key={q}
                onClick={() => {
                  setEtb(String(q));
                  setConfirming(false);
                }}
                className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-bold text-mist hover:border-lilac hover:text-white"
              >
                {q.toLocaleString("en-US")}
              </button>
            ))}
          </div>
          <div className={`rounded-2xl p-4 text-center ${valid ? "bg-ink/70" : "bg-ink/40"}`}>
            <p className="text-[10px] font-bold uppercase tracking-widest text-mist">Player receives</p>
            <p className={`text-3xl font-extrabold ${valid ? "text-lilac-soft" : "text-mist/50"}`}>{units || 0} Units</p>
            {etb && !valid && <p className="mt-1 text-xs text-rose-200">Must be 1,000 to 10,000,000 ETB (5 to 50,000 Units)</p>}
          </div>
          <input ref={noteRef} name="note" placeholder="Note (optional, e.g. Telebirr ref)" className={inputClass} autoComplete="off" />
          {result?.message && (
            <Banner kind={result.ok ? "success" : "error"}>
              {result.ok && <CheckIcon size={14} className="mr-1 inline" />}
              {result.message}
              {result.ok && result.newBalance !== undefined && ` New balance: ${result.newBalance} Units.`}
            </Banner>
          )}
          {confirming && valid ? (
            <div className="space-y-3 rounded-2xl border border-amber-200/30 bg-amber-200/10 p-4">
              <p className="text-sm text-amber-50">
                Add <b className="text-white">{units} Units ({Number(etb).toLocaleString("en-US")} ETB)</b> to{" "}
                <b className="text-white">{p.username}</b> <span className="text-mist">({p.phone_number ?? "no phone"})</span>?
              </p>
              <div className="flex gap-2">
                <button disabled={saving} className={`${primaryButtonClass} flex-1`}>
                  {saving && <SpinnerIcon size={16} />} Yes, add
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirming(false)}
                  className={`${secondaryButtonClass} flex-1 justify-center`}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button type="button" disabled={!valid} onClick={() => setConfirming(true)} className={primaryButtonClass}>
              Confirm deposit
            </button>
          )}
        </form>
      )}
    </div>
  );
}
