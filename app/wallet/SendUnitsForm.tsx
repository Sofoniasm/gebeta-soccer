"use client";

import { useState, useTransition } from "react";
import { findFriend, sendUnitsToFriend, type FriendState } from "./actions";
import { Banner, inputClass, primaryButtonClass } from "@/components/ui";
import { SpinnerIcon } from "@/components/icons";
import { useT } from "@/components/LangProvider";
import { usdLabel } from "@/lib/formats";

/** Two steps: type the number and amount, then check the friend's name and confirm. */
/** `usdRate` is set for abroad (dollar) players: every amount then reads in dollars, never birr. */
export function SendUnitsForm({ maxUnits, leftToday, usdRate }: { maxUnits: number; leftToday: number; usdRate?: number }) {
  const [phone, setPhone] = useState("");
  const [units, setUnits] = useState("1");
  const [friend, setFriend] = useState<FriendState | null>(null);
  const [result, setResult] = useState<FriendState | null>(null);
  const [pending, start] = useTransition();
  const tr = useT();
  const canSend = maxUnits >= 1;
  const inUsd = usdRate != null && usdRate > 0;
  const amount = (Number(units) > 0 ? Number(units) * 200 : 0).toLocaleString("en-US");
  const usdAmount = usdLabel(Number(units) > 0 ? Number(units) : 0, usdRate ?? 0);

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    start(async () => {
      const found = await findFriend(phone);
      if (found.ok) setFriend(found);
      else setResult(found);
    });
  };
  const send = () =>
    start(async () => {
      const sent = await sendUnitsToFriend(friend?.phone ?? "", Number(units));
      setResult(sent);
      setFriend(null);
      if (sent.ok) {
        setPhone("");
        setUnits("1");
      }
    });

  if (friend) {
    return (
      <div className="space-y-3">
        <div className="rounded-2xl border border-lilac/30 bg-ink/60 p-4">
          <p className="text-sm text-mist">{inUsd ? tr("Send {amount} to", { amount: usdAmount }) : tr("Send {amount} ETB to", { amount })}</p>
          <p className="mt-1 text-xl font-extrabold text-lilac-soft">{friend.name}</p>
          <p className="text-xs text-mist">{friend.phone}</p>
          <p className="mt-3 text-xs font-semibold text-amber-100">{tr("Check the name. A transfer cannot be undone.")}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={send} disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
            {pending && <SpinnerIcon size={16} />} {tr("Yes, send")}
          </button>
          <button
            type="button"
            onClick={() => setFriend(null)}
            disabled={pending}
            className="rounded-full border border-white/15 px-5 py-3 text-xs font-bold uppercase tracking-wider text-mist hover:border-lilac hover:text-white disabled:opacity-40"
          >
            {tr("Back")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={check} className="space-y-3">
      {result?.message && <Banner kind={result.ok ? "success" : "error"}>{tr(result.message)}</Banner>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{tr("Friend's phone number")}</span>
          <input type="tel" inputMode="tel" placeholder="0911223344" value={phone} onChange={(e) => setPhone(e.target.value)} required className={inputClass} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">{inUsd ? tr("Units to send") : tr("Units to send (1 unit = 200 ETB)")}</span>
          <input type="number" min={1} max={Math.max(1, maxUnits)} step="0.5" value={units} onChange={(e) => setUnits(e.target.value)} required className={inputClass} />
          <span className="block text-xs text-mist">= {inUsd ? usdAmount : tr("{amount} ETB", { amount })}</span>
        </label>
      </div>
      <button disabled={pending || !canSend} className={`${primaryButtonClass} sm:w-auto`}>
        {pending && <SpinnerIcon size={16} />} {tr("Check name")}
      </button>
      <p className="text-xs text-mist">
        {canSend
          ? inUsd
            ? tr("You can send up to {units} Units now. The most in one day is 25 Units.", { units: maxUnits })
            : tr("You can send up to {units} Units now. The most in one day is 25 Units (5,000 ETB).", { units: maxUnits })
          : leftToday < 1
            ? inUsd
              ? tr("You reached today's limit of 25 Units. Try again tomorrow.")
              : tr("You reached today's limit of 25 Units (5,000 ETB). Try again tomorrow.")
            : tr("You have no Units you can send. Bonus Units and Units you haven't played yet can't be sent, and 1 Unit stays in your account.")}
      </p>
    </form>
  );
}
