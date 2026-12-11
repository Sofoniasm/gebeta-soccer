"use client";

import { primaryButtonClass } from "@/components/ui";
import { SubmitButton } from "../SubmitButton";
import { approveBatch } from "../actions";

/** Approve a batch in one click: the admin checks the total on their own Telebirr/CBE account; every line is credited at once. */
export function BatchApproveForm({ batchId, lines, collector }: { batchId: number; lines: { id: number; label: string; etb: number }[]; collector: string }) {
  const total = lines.reduce((s, l) => s + l.etb, 0);
  return (
    <form action={approveBatch} className="mt-4 space-y-3">
      <input type="hidden" name="batchId" value={batchId} />
      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-widest text-lilac">Show the {lines.length} players</summary>
        <div className="mt-2 divide-y divide-white/5">
          {lines.map((l) => (
            <p key={l.id} className="flex items-center justify-between gap-3 py-1.5">
              <span>{l.label}</span>
              <b>{l.etb.toLocaleString("en-US")} ETB</b>
            </p>
          ))}
        </div>
      </details>
      <SubmitButton className={`${primaryButtonClass} w-full py-4 text-base`} confirm={`Did ${collector} pay you ${total.toLocaleString("en-US")} ETB? All ${lines.length} players are credited now.`}>
        Approve {total.toLocaleString("en-US")} ETB
      </SubmitButton>
    </form>
  );
}
