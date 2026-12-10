import Link from "next/link";
import { getMe } from "@/lib/me";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { ETB_PER_UNIT } from "@/lib/money";
import { AddLineForm, SubmitBatchForm } from "./CollectorForms";
import { removeLine } from "./actions";

export const metadata = { title: "Collect deposits · GebetaSoccer" };
export const dynamic = "force-dynamic";

const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
const etb = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;
const STATUS: Record<string, string> = { draft: "Open", submitted: "Waiting for the admin", approved: "Approved", rejected: "Rejected" };

interface Line { id: number; username: string; phone: string; units: number; status: string; skip_reason: string | null }
interface Batch { id: number; status: string; reference: string | null; created_at: string; commission_units: number | null; admin_note: string | null; total_units: number; lines: Line[] }
interface Overview { collector: boolean; rate?: number; batches?: Batch[] }

export default async function CollectPage() {
  await getMe("/sales/collect");
  const supabase = await createClient();
  const { data } = await supabase.rpc("collector_overview");
  const o = (data ?? { collector: false }) as Overview;

  if (!o.collector) {
    return (
      <AppShell title="Collect deposits" next="/sales/collect">
        <section className={card}>
          <h1 className="text-lg font-extrabold">Collect deposits</h1>
          <p className="mt-3 text-sm text-mist">This page is for collectors. If you gather cash from friends and want to deposit it for them, message our Telegram admin to become a collector.</p>
          <Link href="/sales" className="mt-4 inline-block text-xs font-bold uppercase tracking-widest text-lilac">← Invite friends</Link>
        </section>
      </AppShell>
    );
  }

  const batches = (o.batches ?? []).map((b) => ({ ...b, total_units: Number(b.total_units), lines: b.lines.map((l) => ({ ...l, units: Number(l.units) })) }));
  const draft = batches.find((b) => b.status === "draft") ?? null;
  const past = batches.filter((b) => b.status !== "draft");
  const rate = Number(o.rate ?? 0);

  return (
    <AppShell title="Collect deposits" next="/sales/collect">
      <Link href="/sales" className="mb-4 inline-block text-xs font-bold uppercase tracking-widest text-lilac hover:text-lilac-soft">← Invite friends</Link>

      <section className={`${card} mb-5`}>
        <h1 className="text-lg font-extrabold">Collect deposits</h1>
        <p className="mt-2 text-sm leading-relaxed text-mist">
          1) Add each player and the cash they gave you. 2) Send the total to the admin by Telebirr or CBE. 3) Send the batch with your transaction number. 4) When the admin approves it, every player is credited at once and your {(rate * 100).toFixed(rate * 100 % 1 ? 1 : 0)}% commission is added to your wallet.
        </p>
      </section>

      <section className={`${card} mb-5`}>
        <h2 className="mb-3 text-lg font-extrabold">Current batch</h2>
        <AddLineForm />
        {draft && draft.lines.length > 0 && (
          <>
            <div className="mt-5 divide-y divide-white/5">
              {draft.lines.map((l) => (
                <div key={l.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold">{l.username}</p>
                    <p className="text-xs text-mist">{l.phone}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <b>{etb(l.units)}</b>
                    <form action={removeLine}>
                      <input type="hidden" name="lineId" value={l.id} />
                      <button className="text-xs font-bold text-rose-300 hover:text-rose-200" aria-label={`Remove ${l.username}`}>Remove</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 flex justify-between border-t border-white/10 pt-3 text-sm">
              <span className="text-mist">{draft.lines.length} players · total to send</span>
              <b className="text-lg">{etb(draft.total_units)}</b>
            </p>
            <div className="mt-4">
              <SubmitBatchForm totalEtb={Math.round(draft.total_units * ETB_PER_UNIT)} />
            </div>
          </>
        )}
      </section>

      {past.length > 0 && (
        <section className={card}>
          <h2 className="mb-3 text-lg font-extrabold">Your batches</h2>
          <div className="space-y-4">
            {past.map((b) => (
              <div key={b.id} className="rounded-2xl border border-white/5 bg-ink/50 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b>Batch #{b.id} · {etb(b.total_units)} · {b.lines.length} players</b>
                  <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold">{STATUS[b.status] ?? b.status}</span>
                </div>
                <p className="mt-1 text-xs text-mist">
                  {b.reference ? `Ref ${b.reference} · ` : ""}{new Date(b.created_at).toLocaleDateString("en-GB")}
                  {b.status === "approved" && b.commission_units != null ? ` · your commission ${etb(Number(b.commission_units))}` : ""}
                </p>
                {b.admin_note && <p className="mt-1 text-xs text-mist">Admin: {b.admin_note}</p>}
                {b.lines.some((l) => l.status === "skipped") && (
                  <ul className="mt-2 space-y-0.5 text-xs text-rose-200">
                    {b.lines.filter((l) => l.status === "skipped").map((l) => <li key={l.id}>{l.username}: not credited ({l.skip_reason})</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </AppShell>
  );
}
