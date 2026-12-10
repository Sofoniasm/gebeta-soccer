"use client";

import { useActionState } from "react";
import { addLine, submitBatch, uploadReceipt, type CollectState } from "./actions";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SpinnerIcon } from "@/components/icons";

export function AddLineForm() {
  const [state, action, pending] = useActionState<CollectState, FormData>(addLine, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{state.message}</Banner>}
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto]">
        <input name="who" required placeholder="Phone number or username" autoComplete="off" className={inputClass} aria-label="Player phone number or username" />
        <input name="etb" required inputMode="numeric" placeholder="Amount (ETB)" autoComplete="off" className={inputClass} aria-label="Amount in birr" />
        <button disabled={pending} className={secondaryButtonClass}>
          {pending && <SpinnerIcon size={14} />} Add
        </button>
      </div>
      <p className="text-xs text-mist">At least 1,000 ETB, in steps of 50. The player must already have an account with a confirmed phone number.</p>
    </form>
  );
}

export function SubmitBatchForm({ totalEtb }: { totalEtb: number }) {
  const [state, action, pending] = useActionState<CollectState, FormData>(submitBatch, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{state.message}</Banner>}
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-mist">Telebirr / CBE transaction number of your payment of {totalEtb.toLocaleString("en-US")} ETB</span>
        <input name="reference" required minLength={3} maxLength={120} placeholder="e.g. DAB1C2D3E4" className={inputClass} />
      </label>
      <button disabled={pending} className={`${primaryButtonClass} sm:w-auto`}>
        {pending && <SpinnerIcon size={16} />} Send batch to the admin
      </button>
      <p className="text-xs text-mist">Send exactly {totalEtb.toLocaleString("en-US")} ETB to the admin, then send this batch. Nothing is credited until the admin has received the money and approved it.</p>
    </form>
  );
}

/** Photo of the Telebirr / CBE receipt for the open batch. */
export function ReceiptForm({ attached }: { attached: boolean }) {
  const [state, action, pending] = useActionState<CollectState, FormData>(uploadReceipt, undefined);
  return (
    <form action={action} className="space-y-3">
      {state?.message && <Banner kind={state.ok ? "success" : "error"}>{state.message}</Banner>}
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-mist">Photo of your payment receipt {attached ? "(attached: choose another to replace it)" : "(required)"}</span>
        <input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" required className={inputClass} />
      </label>
      <button disabled={pending} className={secondaryButtonClass}>
        {pending && <SpinnerIcon size={14} />} {attached ? "Replace photo" : "Attach photo"}
      </button>
    </form>
  );
}
