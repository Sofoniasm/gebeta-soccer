"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmCode, getTelegramLinks, sendCode, type VerifyState } from "./actions";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SpinnerIcon } from "@/components/icons";

/** Re-checks every few seconds so the page moves on as soon as Telegram confirms. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 4000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

export function SmsForm() {
  const [sent, sendAction, sending] = useActionState<VerifyState, FormData>(sendCode, undefined);
  const [checked, checkAction, checking] = useActionState<VerifyState, FormData>(confirmCode, undefined);
  return (
    <div className="space-y-3">
      <form action={sendAction}>
        <button disabled={sending} className={`${secondaryButtonClass} w-full py-3`}>
          {sending && <SpinnerIcon size={14} />} {sent?.ok ? "Send a new code" : "Send me an SMS code"}
        </button>
      </form>
      {sent?.message && <Banner kind={sent.ok ? "success" : "error"}>{sent.message}</Banner>}
      {sent?.ok && (
        <form action={checkAction} className="space-y-3">
          <input
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="6-digit code"
            className={`${inputClass} text-center text-2xl font-extrabold tracking-[0.5em]`}
          />
          {checked?.message && <Banner kind="error">{checked.message}</Banner>}
          <button disabled={checking} className={primaryButtonClass}>
            {checking && <SpinnerIcon size={16} />} Confirm code
          </button>
        </form>
      )}
    </div>
  );
}

/** Opens the Telegram app straight on the bot. If nothing opens (no app, blocked), shows the plain link. */
export function TelegramVerifyButton({ label, waiting, fallback }: { label: string; waiting: string; fallback: string }) {
  const [web, setWeb] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function open() {
    setBusy(true);
    setError(null);
    const r: { ok: boolean; app?: string; web?: string; message?: string } = await getTelegramLinks().catch(() => ({ ok: false, message: "Please try again." }));
    setBusy(false);
    if (!r.ok || !r.app || !r.web) return setError(r.message ?? "Please try again.");
    setWeb(r.web);
    window.location.href = r.app;
  }
  return (
    <div className="space-y-3">
      <button type="button" onClick={open} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2aabee] px-6 py-4 text-sm font-bold uppercase tracking-wider text-white shadow-lg shadow-[#2aabee]/25 transition hover:brightness-110 disabled:opacity-60">
        {busy && <SpinnerIcon size={16} />} {label}
      </button>
      {error && <Banner kind="error">{error}</Banner>}
      {web && (
        <div className="rounded-2xl border border-[#2aabee]/30 bg-[#2aabee]/10 p-4 text-center text-sm text-white">
          <p className="font-semibold">{waiting}</p>
          <a href={web} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs font-bold text-[#7fd0f7] underline underline-offset-2">{fallback}</a>
        </div>
      )}
    </div>
  );
}
