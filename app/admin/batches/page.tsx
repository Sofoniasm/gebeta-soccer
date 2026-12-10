import Link from "next/link";
import { requireAdminId } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ETB_PER_UNIT } from "@/lib/money";
import { AppShell } from "@/components/AppShell";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SubmitButton } from "../SubmitButton";
import { rejectBatch } from "../actions";
import { BatchApproveForm } from "./BatchApproveForm";
import { badgeClass, batchBadge } from "@/lib/batch-status";

export const metadata = { title: "Collector batches · Admin · GebetaSoccer" };
export const dynamic = "force-dynamic";

const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
const etb = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;

interface Line { id: number; units: number; status: string; skip_reason: string | null; profiles: { username: string; phone_number: string | null } | null }
interface Batch { id: number; status: string; reference: string | null; receipt_path: string | null; created_at: string; submitted_at: string | null; rate: number | null; commission_units: number | null; admin_note: string | null; profiles: { username: string; phone_number: string | null; collector_rate: number | null } | null; deposit_batch_lines: Line[] }

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string }> }) {
  await requireAdminId("/admin/batches");
  const { msg, err } = await searchParams;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("deposit_batches")
    .select("id, status, reference, receipt_path, created_at, submitted_at, rate, commission_units, admin_note, profiles!deposit_batches_collector_id_fkey(username, phone_number, collector_rate), deposit_batch_lines(id, units, status, skip_reason, profiles(username, phone_number))")
    .neq("status", "draft")
    .order("id", { ascending: false })
    .limit(60);
  const batches = ((data ?? []) as unknown as Batch[]).map((b) => ({ ...b, deposit_batch_lines: b.deposit_batch_lines.map((l) => ({ ...l, units: Number(l.units) })) }));
  const waiting = batches.filter((b) => b.status === "submitted");
  const done = batches.filter((b) => b.status !== "submitted");
  const total = (b: Batch) => b.deposit_batch_lines.reduce((s, l) => s + l.units, 0);
  // The receipt photo is private: the admin opens it through a link that works for one hour.
  const receiptUrl = new Map<number, string>();
  for (const b of batches) {
    if (!b.receipt_path) continue;
    const { data: signed } = await admin.storage.from("batch-receipts").createSignedUrl(b.receipt_path, 3600);
    if (signed?.signedUrl) receiptUrl.set(b.id, signed.signedUrl);
  }

  return (
    <AppShell title="Collector batches" next="/admin/batches">
      {msg && <div className="mb-4"><Banner kind="success">{msg}</Banner></div>}
      {err && <div className="mb-4"><Banner kind="error">{err}</Banner></div>}
      {error && <div className="mb-4"><Banner kind="error">Run the 0078 SQL first (collectors). {error.message}</Banner></div>}

      <section className={`${card} mb-5`}>
        <h1 className="text-lg font-extrabold">Collector batches</h1>
        <p className="mt-2 text-sm text-mist">
          A collector sends you one payment for a list of players. Check that the money arrived, type the amount you received, and approve: every player is credited at once and the collector&apos;s commission is paid from the house. To make someone a collector, open their page under <Link href="/admin/players" className="text-lilac">Players</Link>.
        </p>
      </section>

      <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">Waiting for approval ({waiting.length})</h2>
      {waiting.length === 0 && <p className="mb-6 text-sm text-mist">Nothing waiting.</p>}
      <div className="mb-8 space-y-5">
        {waiting.map((b) => (
          <section key={b.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold">Batch #{b.id} · {b.profiles?.username} ({b.profiles?.phone_number ?? "no phone"})</h3>
              <span className="text-2xl font-extrabold">{etb(total(b))}</span>
            </div>
            <p className="mt-1 text-xs text-mist">Reference <b className="text-white">{b.reference}</b> · commission rate {((b.profiles?.collector_rate ?? 0) * 100).toFixed(1)}% = {etb(Math.floor(total(b) * Number(b.profiles?.collector_rate ?? 0) * 100) / 100)}</p>
            <p className="mt-2 text-xs text-mist">
              {b.deposit_batch_lines.length} players · receipt:{" "}
              {receiptUrl.get(b.id) ? <a href={receiptUrl.get(b.id)} target="_blank" rel="noopener noreferrer" className="font-semibold text-lilac underline">open photo</a> : <span className="text-rose-200">none attached</span>}
            </p>
            <BatchApproveForm
              batchId={b.id}
              lines={b.deposit_batch_lines.map((l) => ({ id: l.id, label: `${l.profiles?.username ?? "?"} ${l.profiles?.phone_number ?? ""}`.trim(), etb: Math.round(l.units * ETB_PER_UNIT) }))}
            />
            <form action={rejectBatch} className="mt-3 flex flex-wrap items-end gap-3">
              <input type="hidden" name="batchId" value={b.id} />
              <input name="note" placeholder="Reason (the collector sees it)" className={`${inputClass} sm:max-w-xs`} />
              <SubmitButton className={secondaryButtonClass} confirm={`Reject batch #${b.id}? Nobody is credited.`}>Reject</SubmitButton>
            </form>
          </section>
        ))}
      </div>

      <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">History</h2>
      <section className={card}>
        {done.length === 0 ? <p className="text-sm text-mist">No decided batches yet.</p> : (
          <div className="divide-y divide-white/5 text-sm">
            {done.map((b) => (
              <div key={b.id} className="py-3">
                <div className="flex flex-wrap justify-between gap-2">
                  <span><b>#{b.id}</b> · {b.profiles?.username} · {b.deposit_batch_lines.length} players</span>
                  <span>
                    <b>{etb(total(b))}</b>{" "}
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeClass[batchBadge(b.status, b.deposit_batch_lines).tone]}`}>{batchBadge(b.status, b.deposit_batch_lines).label}</span>
                    {b.status === "approved" && b.commission_units != null ? ` · commission ${etb(Number(b.commission_units))}` : ""}
                  </span>
                </div>
                {b.deposit_batch_lines.filter((l) => l.status === "skipped").map((l) => (
                  <p key={l.id} className="text-xs text-rose-200">{l.profiles?.username}: not credited ({l.skip_reason}). The collector must settle this with you.</p>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
