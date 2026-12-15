import Link from "next/link";
import { getMe } from "@/lib/me";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { ETB_PER_UNIT } from "@/lib/money";
import { AddLineForm, SubmitBatchForm } from "./CollectorForms";
import { badgeClass, batchBadge } from "@/lib/batch-status";
import { removeLine } from "./actions";

export const metadata = { title: "Collect deposits · GebetaSoccer" };
export const dynamic = "force-dynamic";

const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
const etb = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;

interface Line { id: number; username: string; phone: string; units: number; status: string; skip_reason: string | null }
interface Batch { id: number; status: string; reference: string | null; created_at: string; commission_units: number | null; admin_note: string | null; total_units: number; has_receipt?: boolean; held?: { units: number; status: string; release_at: string; note: string | null } | null; lines: Line[] }
interface Overview { collector: boolean; rate?: number; today_units?: number; pending_units?: number; paid_units?: number; held_units?: number; batches?: Batch[] }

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

  // My report: client money, commission and the collector's own play, kept apart.
  const { data: auth } = await supabase.auth.getUser();
  const { data: ledger } = await supabase.from("wallet_ledger").select("amount_units, kind, reference").eq("user_id", auth.user?.id ?? "").in("kind", ["commission", "entry_fee", "subscription", "payout", "refund"]).limit(5000);
  let commissionEarned = 0, staked = 0, won = 0, refunded = 0;
  for (const r of (ledger ?? []) as { amount_units: number; kind: string; reference: string | null }[]) {
    const u = Number(r.amount_units);
    if (r.kind === "commission") { if ((r.reference ?? "").startsWith("Collector commission")) commissionEarned += u; }
    else if (r.kind === "entry_fee" || r.kind === "subscription") staked += -u;
    else if (r.kind === "payout") won += u;
    else if (r.kind === "refund" && !(r.reference ?? "").startsWith("Withdrawal")) refunded += u;
  }
  const approved = batches.filter((b) => b.status === "approved");
  const creditedUnits = approved.reduce((sum, b) => sum + b.lines.filter((l) => l.status === "credited").reduce((a, l) => a + l.units, 0), 0);
  const creditedPlayers = approved.reduce((n, b) => n + b.lines.filter((l) => l.status === "credited").length, 0);
  const stillToEarn = Number(o.held_units ?? 0);
  const playNet = won + refunded - staked;

  return (
    <AppShell title="Collect deposits" next="/sales/collect">
      <Link href="/sales" className="mb-4 inline-block text-xs font-bold uppercase tracking-widest text-lilac hover:text-lilac-soft">← Invite friends</Link>

      <section className={`${card} mb-5`}>
        <h1 className="text-lg font-extrabold">Collect deposits</h1>
        <p className="mt-2 text-sm leading-relaxed text-mist">
          1) Add each player and the cash they gave you. 2) Send the total to the admin by Telebirr or CBE. 3) Press Send batch to the admin. 4) Nothing is credited until the admin has checked your payment and approved the batch; then every player is credited at once.
        </p>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-mist">
          <li>You earn {(rate * 100).toFixed(rate * 100 % 1 ? 1 : 0)}% only on the FIRST deposit of a player YOU registered. A second deposit from the same player earns 0%, and a player who signed up alone earns you nothing. The player is still credited in every case.</li>
          <li>Your commission is paid a quarter at approval and the rest as that player plays, within 21 days.</li>
          <li>Players you deposit for can play at once, but can only withdraw after playing 1.8 times their deposit and waiting 7 days.</li>
          <li>Players request their own withdrawals in the app; you cannot withdraw for them.</li>
          <li>Always send the real Telebirr/CBE transaction number. A made-up or reversed payment is refused and can end your collector account.</li>
        </ul>
      </section>

      <section className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Collected today", etb(Number(o.today_units ?? 0))],
          ["Waiting for the admin", etb(Number(o.pending_units ?? 0))],
          ["Commission paid", etb(Number(o.paid_units ?? 0))],
          ["Commission still to earn (as they play)", etb(Number(o.held_units ?? 0))],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-white/5 bg-card/60 p-4">
            <p className="text-xs text-mist">{label}</p>
            <p className="mt-1 text-lg font-extrabold">{value}</p>
          </div>
        ))}
      </section>

      <section className={`${card} mb-5`}>
        <h2 className="text-lg font-extrabold">My report</h2>
        <p className="mt-1 text-xs text-mist">Three separate things. The cash you collect from clients is never part of your wallet.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/5 bg-ink/50 p-4 text-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-lilac">1 · Client money</p>
            <p className="mt-2 flex justify-between"><span className="text-mist">Approved (last 20 batches)</span><b>{etb(creditedUnits)}</b></p>
            <p className="flex justify-between"><span className="text-mist">Players credited</span><b>{creditedPlayers}</b></p>
            <p className="flex justify-between"><span className="text-mist">Waiting for the admin</span><b>{etb(Number(o.pending_units ?? 0))}</b></p>
            <p className="mt-2 text-xs text-mist">You hold this cash and send it to the admin. It goes to your clients, not to you.</p>
          </div>
          <div className="rounded-2xl border border-white/5 bg-ink/50 p-4 text-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-lilac">2 · My commission</p>
            <p className="mt-2 flex justify-between"><span className="text-mist">Earned and paid</span><b>{etb(commissionEarned)}</b></p>
            <p className="flex justify-between"><span className="text-mist">Still to earn</span><b>{etb(stillToEarn)}</b></p>
            <p className="flex justify-between"><span className="text-mist">Rate</span><b>{(rate * 100).toFixed(rate * 100 % 1 ? 1 : 0)}%</b></p>
            <p className="mt-2 text-xs text-mist">Paid into your wallet. The rest comes as your clients play.</p>
          </div>
          <div className="rounded-2xl border border-white/5 bg-ink/50 p-4 text-sm">
            <p className="text-xs font-bold uppercase tracking-widest text-lilac">3 · My own play</p>
            <p className="mt-2 flex justify-between"><span className="text-mist">Staked</span><b>{etb(staked)}</b></p>
            <p className="flex justify-between"><span className="text-mist">Won (with refunds)</span><b>{etb(won + refunded)}</b></p>
            <p className="flex justify-between"><span className="text-mist">Result</span><b className={playNet >= 0 ? "text-emerald-200" : "text-rose-200"}>{playNet >= 0 ? "+" : "-"}{etb(Math.abs(playNet))}</b></p>
            <p className="mt-2 text-xs text-mist">Your own bets, apart from your sales.</p>
          </div>
        </div>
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
            <div className="mt-4 space-y-4">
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
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${badgeClass[batchBadge(b.status, b.lines).tone]}`}>{batchBadge(b.status, b.lines).label}</span>
                </div>
                <p className="mt-1 text-xs text-mist">
                  {b.reference ? `Ref ${b.reference} · ` : ""}{new Date(b.created_at).toLocaleDateString("en-GB")}
                  {b.status === "approved" && b.commission_units != null ? ` · your commission ${etb(Number(b.commission_units))}` : ""}
                </p>
                {b.held && (
                  <p className="mt-1 text-xs text-mist">
                    {b.held.status === "held" && `Held commission ${etb(Number(b.held.units))}: paid on ${new Date(b.held.release_at).toLocaleDateString("en-GB")} if the players play.`}
                    {b.held.status === "released" && `Held commission ${etb(Number(b.held.units))} was paid.`}
                    {b.held.status === "cancelled" && `Held commission ${etb(Number(b.held.units))} was cancelled: ${b.held.note ?? "too many early withdrawals"}.`}
                  </p>
                )}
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
