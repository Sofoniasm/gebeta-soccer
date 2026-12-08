"use client";

import { makeT } from "@/lib/i18n/app";
import { useActionState, useState } from "react";
import { createLeague, joinLeague, type LeagueFormState } from "./actions";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { CheckIcon, SendIcon, SpinnerIcon } from "@/components/icons";
import { useT } from "@/components/LangProvider";

const ETB = 200;

export function CreateLeagueForm({ rounds, balance }: { rounds: { id: number; name: string }[]; balance: number }) {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(createLeague, undefined);
  const [type, setType] = useState<"free" | "paid">("free");
  const tr = useT();
  const [fee, setFee] = useState("5");
  const feeN = Number(fee) || 0;

  if (rounds.length === 0) {
    return <p className="text-sm text-mist">{tr("There's no open round right now. Leagues can be created when the next round opens.")}</p>;
  }

  return (
    <form action={action} className="space-y-4">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{tr(state.message)}</Banner>}
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-mist">{tr("League name")}</span>
        <input name="name" required minLength={3} maxLength={40} placeholder={tr("e.g. The Boys")} className={inputClass} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-mist">{tr("Round (its matches)")}</span>
        <select name="roundId" className={inputClass} defaultValue={rounds[0].id}>
          {rounds.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </label>

      <input type="hidden" name="type" value={type} />
      <div className="grid grid-cols-2 gap-2">
        {(["free", "paid"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setType(t)}
            className={`rounded-2xl border p-3 text-left transition ${
              type === t ? "border-lilac bg-lilac/15" : "border-white/10 bg-ink/40 hover:border-white/25"
            }`}
          >
            <span className="block text-sm font-extrabold">{tr(t === "free" ? "Free league" : "Paid league")}</span>
            <span className="block text-xs text-mist">{tr(t === "free" ? "Just for bragging rights" : "Everyone pays · winner gets their fee back + 70% of the rest")}</span>
          </button>
        ))}
      </div>

      {type === "paid" && (
        <div className="space-y-2 rounded-2xl border border-white/10 bg-ink/40 p-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-mist">{tr("Entry fee per player (5–50 Units)")}</span>
            <input
              name="fee"
              type="number"
              min={5}
              max={50}
              step={1}
              value={fee}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFee(e.target.value)}
              className={`${inputClass} text-xl font-extrabold`}
            />
          </label>
          <p className="text-xs text-mist">
            {tr("= {fee} ETB each. With 10 friends the winner gets {win} ETB (their own fee back + 70% of the other 9 fees).", { fee: (feeN * ETB).toLocaleString("en-US"), win: (feeN * ETB + feeN * 9 * 0.7 * ETB).toLocaleString("en-US") })}
          </p>
          <p className="text-xs text-mist">
            {balance >= feeN
              ? tr("Your fee is taken from your wallet now (you have {n} Units).", { n: balance })
              : tr("You have {n} Units — you'll be in as soon as the admin confirms your payment on Telegram.", { n: balance })}
          </p>
        </div>
      )}

      <button disabled={pending} className={primaryButtonClass}>
        {pending && <SpinnerIcon size={16} />} {tr("Create league")}
      </button>
    </form>
  );
}

export function JoinLeagueBox({
  code,
  fee,
  balance,
  status,
}: {
  code: string;
  fee: number;
  balance: number;
  status: "none" | "pending" | "rejected";
}) {
  const [state, action, pending] = useActionState<LeagueFormState, FormData>(joinLeague, undefined);
  const isPending = status === "pending" || (state?.ok && !!state.message);
  const tr = useT();

  if (isPending) {
    return (
      <div className="space-y-2 rounded-2xl border border-amber-200/30 bg-amber-200/10 p-4 text-sm">
        <p className="font-bold text-amber-50">⏳ {tr("Waiting for payment confirmation")}</p>
        <p className="text-mist">
          {tr("Send {amount} ETB to the admin on Telegram and mention code {code}. You'll get a notification as soon as you're in.", { amount: (fee * ETB).toLocaleString("en-US"), code })}
        </p>
        {balance >= fee && (
          <form action={action}>
            <input type="hidden" name="code" value={code} />
            <input type="hidden" name="pay" value="wallet" />
            <button disabled={pending} className={`${secondaryButtonClass} mt-1`}>
              {pending && <SpinnerIcon size={14} />} {tr("Or pay {n} Units from my wallet now", { n: fee })}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {state?.message && !state.ok && <Banner kind="error">{tr(state.message)}</Banner>}
      {status === "rejected" && <Banner kind="error">{tr("Your last request wasn't approved. You can ask again.")}</Banner>}
      {fee === 0 ? (
        <form action={action}>
          <input type="hidden" name="code" value={code} />
          <input type="hidden" name="pay" value="wallet" />
          <button disabled={pending} className={primaryButtonClass}>
            {pending ? <SpinnerIcon size={16} /> : <CheckIcon size={16} />} {tr("Join free league")}
          </button>
        </form>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          <form action={action}>
            <input type="hidden" name="code" value={code} />
            <input type="hidden" name="pay" value="wallet" />
            <button disabled={pending || balance < fee} className={`${primaryButtonClass} w-full`}>
              {pending && <SpinnerIcon size={16} />} {tr("Pay {n} Units & join", { n: fee })}
            </button>
            <p className="mt-1 text-center text-[11px] text-mist">
              {balance >= fee ? tr("From your wallet ({n} Units)", { n: balance }) : tr("You have {n} Units", { n: balance })}
            </p>
          </form>
          <form action={action}>
            <input type="hidden" name="code" value={code} />
            <input type="hidden" name="pay" value="request" />
            <button disabled={pending} className={`${secondaryButtonClass} w-full justify-center`}>
              <SendIcon size={14} /> {tr("Request to join")}
            </button>
            <p className="mt-1 text-center text-[11px] text-mist">{tr("Pay {amount} ETB to the admin on Telegram", { amount: (fee * ETB).toLocaleString("en-US") })}</p>
          </form>
        </div>
      )}
    </div>
  );
}

export function CopyInvite({ url, code, name }: { url: string; code: string; name: string }) {
  const [copied, setCopied] = useState(false);
  const tr = useT();
  const share = makeT("am")("Join my GebetaSoccer league “{name}” — predict the scores and beat me! {url} (code {code})", { name, url, code });
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input readOnly value={url} className={`${inputClass} text-sm`} onFocus={(e: React.FocusEvent<HTMLInputElement>) => e.target.select()} />
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              /* clipboard blocked: the field is selectable */
            }
          }}
          className={`${secondaryButtonClass} shrink-0`}
        >
          {tr(copied ? "Copied!" : "Copy")}
        </button>
      </div>
      <a
        href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(share)}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2aabee] px-5 py-3 text-xs font-bold uppercase tracking-wider text-white hover:brightness-110"
      >
        <SendIcon size={14} /> {tr("Share on Telegram")}
      </a>
    </div>
  );
}
