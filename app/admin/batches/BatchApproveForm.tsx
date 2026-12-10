"use client";

import { useState } from "react";
import { inputClass, primaryButtonClass } from "@/components/ui";
import { SubmitButton } from "../SubmitButton";
import { approveBatch } from "../actions";

/** Approve a batch: untick a player to refuse that line; the amount received must match the lines that stay. */
export function BatchApproveForm({ batchId, lines }: { batchId: number; lines: { id: number; label: string; etb: number }[] }) {
  const [refused, setRefused] = useState<Set<number>>(new Set());
  const keep = lines.filter((l) => !refused.has(l.id));
  const total = keep.reduce((s, l) => s + l.etb, 0);
  const toggle = (id: number) =>
    setRefused((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <form action={approveBatch} className="mt-4 space-y-3">
      <input type="hidden" name="batchId" value={batchId} />
      <div className="divide-y divide-white/5 text-sm">
        {lines.map((l) => (
          <label key={l.id} className="flex cursor-pointer items-center justify-between gap-3 py-1.5">
            <span className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!refused.has(l.id)}
                onChange={() => toggle(l.id)}
                className="h-4 w-4 accent-lime-300"
                aria-label={`Credit ${l.label}`}
              />
              <input type="checkbox" name="reject" value={l.id} checked={refused.has(l.id)} readOnly hidden />
              <span className={refused.has(l.id) ? "text-mist line-through" : ""}>{l.label}</span>
            </span>
            <b className={refused.has(l.id) ? "text-mist line-through" : ""}>{l.etb.toLocaleString("en-US")} ETB</b>
          </label>
        ))}
      </div>
      <p className="text-xs text-mist">
        {refused.size > 0 ? `${refused.size} line(s) refused. ` : "Untick a player to refuse only that line. "}
        Lines credited: <b className="text-white">{keep.length}</b> · to receive: <b className="text-white">{total.toLocaleString("en-US")} ETB</b>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-mist">Amount you received (ETB)</span>
          <input name="received" required inputMode="numeric" placeholder={String(total)} className={inputClass} />
        </label>
        <SubmitButton className={`${primaryButtonClass} sm:w-auto`} confirm={`Approve ${keep.length} line(s) of batch #${batchId}? They are credited now.`}>
          {refused.size > 0 ? "Approve the ticked lines" : "Approve and credit all"}
        </SubmitButton>
      </div>
    </form>
  );
}
