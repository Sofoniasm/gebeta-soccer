import Link from "next/link";
import { requireAdminId } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ETB_PER_UNIT } from "@/lib/money";
import { AppShell } from "@/components/AppShell";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SubmitButton } from "../SubmitButton";
import { decideCollectorApplication, inviteCollector, rejectBatch, removeCollectorInvite, setCollectorRate } from "../actions";
import { BatchApproveForm } from "./BatchApproveForm";
import { badgeClass, batchBadge } from "@/lib/batch-status";

export const metadata = { title: "Collector batches · Admin · GebetaSoccer" };
export const dynamic = "force-dynamic";

const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
const etb = (units: number) => `${Math.round(units * ETB_PER_UNIT).toLocaleString("en-US")} ETB`;

interface Line { id: number; units: number; status: string; skip_reason: string | null; profiles: { username: string; phone_number: string | null } | null }
interface Batch { id: number; status: string; reference: string | null; receipt_path: string | null; created_at: string; submitted_at: string | null; rate: number | null; commission_units: number | null; admin_note: string | null; profiles: { username: string; phone_number: string | null; collector_rate: number | null } | null; deposit_batch_lines: Line[] }

export default async function BatchesPage({ searchParams }: { searchParams: Promise<{ msg?: string; err?: string; cq?: string }> }) {
  await requireAdminId("/admin/batches");
  const { msg, err, cq } = await searchParams;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("deposit_batches")
    .select("id, status, reference, receipt_path, created_at, submitted_at, rate, commission_units, admin_note, profiles!deposit_batches_collector_id_fkey(username, phone_number, collector_rate), deposit_batch_lines(id, units, status, skip_reason, profiles(username, phone_number))")
    .not("status", "in", "(draft,submitted)")
    .order("id", { ascending: false })
    .limit(60);
  const { data: waitData } = await admin
    .from("deposit_batches")
    .select("id, status, reference, receipt_path, created_at, submitted_at, rate, commission_units, admin_note, profiles!deposit_batches_collector_id_fkey(username, phone_number, collector_rate), deposit_batch_lines(id, units, status, skip_reason, profiles(username, phone_number))")
    .eq("status", "submitted")
    .order("id", { ascending: true })
    .limit(300);
  const batches = ((data ?? []) as unknown as Batch[]).map((b) => ({ ...b, deposit_batch_lines: b.deposit_batch_lines.map((l) => ({ ...l, units: Number(l.units) })) }));
  const { data: inviteData } = await admin.from("collector_invites").select("id, phone, rate, created_at, used_at").order("id", { ascending: false }).limit(30);
  const invites = (inviteData ?? []) as { id: number; phone: string; rate: number; created_at: string; used_at: string | null }[];
  const { data: colData } = await admin.from("profiles").select("id, username, phone_number, collector_rate").not("collector_rate", "is", null).order("username").limit(200);
  const collectors = (colData ?? []) as { id: string; username: string; phone_number: string | null; collector_rate: number }[];
  const { data: appData } = await admin
    .from("collector_applications")
    .select("id, note, created_at, profiles!collector_applications_user_id_fkey(username, phone_number, created_at)")
    .eq("status", "pending")
    .order("id", { ascending: true })
    .limit(100);
  const applications = (appData ?? []) as unknown as { id: number; note: string | null; created_at: string; profiles: { username: string; phone_number: string | null; created_at: string } | null }[];
  const term = (cq ?? "").trim().replace(/[%,()]/g, " ").trim();
  let found: { id: string; username: string; email: string | null; phone_number: string | null; created_at: string; collector_rate: number | null }[] = [];
  if (term) {
    const digits = term.replace(/\D/g, "");
    const filters = [`username.ilike.%${term}%`, `email.ilike.%${term}%`];
    if (digits.length >= 4) filters.push(`phone_number.ilike.%${digits.slice(-9)}%`);
    const { data: f } = await admin.from("profiles").select("id, username, email, phone_number, created_at, collector_rate").or(filters.join(",")).order("username").limit(100);
    found = (f ?? []) as typeof found;
  }
  const waiting = ((waitData ?? []) as unknown as Batch[]).map((b) => ({ ...b, deposit_batch_lines: b.deposit_batch_lines.map((l) => ({ ...l, units: Number(l.units) })) }));
  const done = batches;
  const todayAddis = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  const byCollector = new Map<string, { name: string; n: number; units: number; commission: number }>();
  for (const b of done) {
    if (b.status !== "approved") continue;
    if (new Date(new Date(b.submitted_at ?? b.created_at).getTime() + 3 * 3600_000).toISOString().slice(0, 10) !== todayAddis) continue;
    const name = b.profiles?.username ?? "?";
    const cur = byCollector.get(name) ?? { name, n: 0, units: 0, commission: 0 };
    cur.n += 1; cur.units += b.deposit_batch_lines.filter((l) => l.status === "credited").reduce((a, l) => a + l.units, 0); cur.commission += Number(b.commission_units ?? 0);
    byCollector.set(name, cur);
  }
  const todayRows = [...byCollector.values()].sort((a, b) => b.units - a.units);
  const waitingTotal = waiting.reduce((a, b) => a + b.deposit_batch_lines.reduce((x, l) => x + l.units, 0), 0);
  const total = (b: Batch) => b.deposit_batch_lines.reduce((s, l) => s + l.units, 0);
  // The receipt photo is private: the admin opens it through a link that works for one hour.
  const receiptUrl = new Map<number, string>();
  for (const b of [...waiting, ...batches]) {
    if (!b.receipt_path) continue;
    const { data: signed } = await admin.storage.from("batch-receipts").createSignedUrl(b.receipt_path, 3600);
    if (signed?.signedUrl) receiptUrl.set(b.id, signed.signedUrl);
  }

  return (
    <AppShell title="Collector batches" next="/admin/batches">
      {msg && <div className="mb-4"><Banner kind="success">{msg}</Banner></div>}
      {err && <div className="mb-4"><Banner kind="error">{err}</Banner></div>}
      {error && <div className="mb-4"><Banner kind="error">Run the 0078 SQL first (collectors). {error.message}</Banner></div>}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Waiting for you", value: String(waiting.length), sub: waiting.length === 1 ? "batch" : "batches", tone: waiting.length > 0 ? "text-amber-200" : "text-emerald-200" },
          { label: "Money to check", value: etb(waitingTotal), sub: "on your Telebirr / CBE", tone: "text-white" },
          { label: "Approved today", value: etb(todayRows.reduce((s, r) => s + r.units, 0)), sub: `${todayRows.reduce((s, r) => s + r.n, 0)} batches`, tone: "text-white" },
          { label: "Commission today", value: etb(todayRows.reduce((s, r) => s + r.commission, 0)), sub: "paid and held", tone: "text-lilac" },
        ].map((t) => (
          <div key={t.label} className="rounded-2xl border border-white/5 bg-card/60 p-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-mist">{t.label}</p>
            <p className={`mt-1 text-xl font-extrabold ${t.tone}`}>{t.value}</p>
            <p className="text-xs text-mist">{t.sub}</p>
          </div>
        ))}
      </div>

      {applications.length > 0 && (
        <>
          <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">Want to become a sales person ({applications.length})</h2>
          <div className="mb-8 space-y-3">
            {applications.map((a) => (
              <section key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border border-lilac/25 bg-lilac/[0.04] p-5">
                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold">{a.profiles?.username ?? "?"}</p>
                  <p className="truncate text-xs text-mist">{a.profiles?.phone_number ?? "no phone"} · applied {new Date(a.created_at).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa", day: "2-digit", month: "short" })} · joined {a.profiles ? new Date(a.profiles.created_at).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa", day: "2-digit", month: "short", year: "numeric" }) : "?"}</p>
                  {a.note ? <p className="mt-1 text-sm text-mist">“{a.note}”</p> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <form action={decideCollectorApplication} className="flex items-center gap-2">
                    <input type="hidden" name="applicationId" value={a.id} />
                    <input type="hidden" name="decision" value="approve" />
                    <input name="rate" type="number" step="0.5" min="0" max="20" defaultValue="4" className={`${inputClass} w-20 py-1.5`} aria-label="Commission percent" />
                    <SubmitButton className={`${primaryButtonClass} sm:w-auto`} confirm="Make this person a sales person? They can then send deposit batches.">Approve</SubmitButton>
                  </form>
                  <form action={decideCollectorApplication}>
                    <input type="hidden" name="applicationId" value={a.id} />
                    <input type="hidden" name="decision" value="reject" />
                    <SubmitButton className="px-2 py-2 text-xs font-bold text-rose-300 hover:text-rose-200">Refuse</SubmitButton>
                  </form>
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">Waiting for your approval</h2>
      {waiting.length === 0 ? (
        <section className="mb-8 rounded-[2rem] border border-emerald-300/20 bg-emerald-300/5 p-8 text-center">
          <p className="text-3xl">✓</p>
          <p className="mt-2 text-lg font-extrabold text-emerald-200">All clear</p>
          <p className="mt-1 text-sm text-mist">No batch is waiting. When a sales person sends one, it shows here.</p>
        </section>
      ) : (
        <div className="mb-8 space-y-4">
          {waiting.map((b) => {
            const rate = Number(b.profiles?.collector_rate ?? 0);
            const sent = new Date(b.submitted_at ?? b.created_at).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
            return (
              <section key={b.id} className="rounded-[2rem] border border-amber-300/25 bg-amber-300/[0.04] p-5 sm:p-6">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-lilac/20 text-lg font-extrabold text-lilac">{(b.profiles?.username ?? "?").slice(0, 1).toUpperCase()}</span>
                    <div className="min-w-0">
                      <p className="truncate text-lg font-extrabold">{b.profiles?.username ?? "?"}</p>
                      <p className="truncate text-xs text-mist">{b.profiles?.phone_number ?? "no phone"} · sent {sent} · batch #{b.id}</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-2xl font-extrabold sm:text-3xl">{etb(total(b))}</p>
                    <p className="text-xs text-mist">{b.deposit_batch_lines.length} players</p>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-mist">Most they can earn ({(rate * 100).toFixed(rate * 100 % 1 ? 1 : 0)}%, first deposits of players only)</p><p className="font-bold">{etb(Math.floor(total(b) * rate * 100) / 100)}</p></div>
                  <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-xs text-mist">You keep (at least)</p><p className="font-bold">{etb(total(b) - Math.floor(total(b) * rate * 100) / 100)}</p></div>
                </div>
                {b.reference || receiptUrl.get(b.id) ? (
                  <p className="mt-3 text-xs text-mist">
                    {b.reference ? <>Note <b className="text-white">{b.reference}</b></> : null}
                    {receiptUrl.get(b.id) ? <>{b.reference ? " · " : ""}<a href={receiptUrl.get(b.id)} target="_blank" rel="noopener noreferrer" className="font-semibold text-lilac underline">open receipt photo</a></> : null}
                  </p>
                ) : null}
                <BatchApproveForm
                  batchId={b.id}
                  collector={b.profiles?.username ?? "the collector"}
                  lines={b.deposit_batch_lines.map((l) => ({ id: l.id, label: `${l.profiles?.username ?? "?"} ${l.profiles?.phone_number ?? ""}`.trim(), etb: Math.round(l.units * ETB_PER_UNIT) }))}
                />
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs font-bold uppercase tracking-widest text-rose-300">Money did not arrive? Reject</summary>
                  <form action={rejectBatch} className="mt-3 flex flex-wrap items-end gap-3">
                    <input type="hidden" name="batchId" value={b.id} />
                    <input name="note" placeholder="Reason (the sales person sees it)" className={`${inputClass} sm:max-w-xs`} />
                    <SubmitButton className={secondaryButtonClass} confirm={`Reject batch #${b.id}? Nobody is credited.`}>Reject</SubmitButton>
                  </form>
                </details>
              </section>
            );
          })}
        </div>
      )}

      {todayRows.length > 0 && (
        <>
          <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">Today by sales person</h2>
          <section className={`${card} mb-8`}>
            <div className="space-y-3">
              {todayRows.map((r) => (
                <div key={r.name}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <b>{r.name}</b>
                    <span className="text-mist">{r.n} batch{r.n === 1 ? "" : "es"} · <b className="text-white">{etb(r.units)}</b> · commission {etb(r.commission)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-lilac" style={{ width: `${Math.max(4, Math.round((r.units / (todayRows[0]?.units || 1)) * 100))}%` }} /></div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">Recent batches</h2>
      <section className={`${card} mb-8`}>
        {done.length === 0 ? <p className="text-sm text-mist">No decided batches yet.</p> : (
          <div className="divide-y divide-white/5 text-sm">
            {done.map((b) => (
              <div key={b.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-white/5 text-sm font-extrabold">{(b.profiles?.username ?? "?").slice(0, 1).toUpperCase()}</span>
                    <span><b>{b.profiles?.username}</b><span className="block text-xs text-mist">#{b.id} · {b.deposit_batch_lines.length} players · {new Date(b.submitted_at ?? b.created_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}</span></span>
                  </span>
                  <span className="text-right">
                    <b>{etb(total(b))}</b>
                    <span className="mt-0.5 flex items-center justify-end gap-2">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badgeClass[batchBadge(b.status, b.deposit_batch_lines).tone]}`}>{batchBadge(b.status, b.deposit_batch_lines).label}</span>
                      {b.status === "approved" && b.commission_units != null ? <span className="text-xs text-mist">commission {etb(Number(b.commission_units))}</span> : null}
                    </span>
                  </span>
                </div>
                {b.deposit_batch_lines.filter((l) => l.status === "skipped").map((l) => (
                  <p key={l.id} className="mt-1 text-xs text-rose-200">{l.profiles?.username}: not credited ({l.skip_reason}). The sales person must settle this with you.</p>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-lilac">Your sales people ({collectors.length})</h2>
      <section className={`${card} mb-5`}>
        {collectors.length === 0 ? <p className="text-sm text-mist">No sales people yet. Add one below.</p> : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {collectors.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-ink/50 p-3">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lilac/20 font-extrabold text-lilac">{c.username.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0"><b className="block truncate">{c.username}</b><span className="block truncate text-xs text-mist">{c.phone_number ?? "no phone"} · {(Number(c.collector_rate) * 100).toFixed(Number(c.collector_rate) * 100 % 1 ? 1 : 0)}%</span></span>
                </span>
                <form action={setCollectorRate}>
                  <input type="hidden" name="userId" value={c.id} />
                  <input type="hidden" name="rate" value="" />
                  <button className="text-xs font-bold text-rose-300 hover:text-rose-200">Remove</button>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>

      <details className="mb-5" open={Boolean(term) || collectors.length === 0}>
        <summary className="mb-3 cursor-pointer text-xs font-bold uppercase tracking-widest text-lilac">Add a sales person</summary>
      <section className={`${card} mb-5`}>
        <h2 className="text-base font-extrabold">Find a player and make them a sales person</h2>
        <p className="mt-1 text-xs text-mist">Search by name, phone or email. Every match is listed, even if many players share a name, so choose the right one by their phone number.</p>
        <form method="get" className="mt-3 flex flex-wrap items-end gap-3">
          <input name="cq" defaultValue={cq ?? ""} placeholder="Name, phone or email" className={`${inputClass} w-64`} />
          <SubmitButton className={`${secondaryButtonClass} sm:w-auto`}>Search</SubmitButton>
        </form>
        {term && (
          <div className="mt-4 divide-y divide-white/5 text-sm">
            {found.length === 0 && <p className="text-mist">Nobody found for “{term}”.</p>}
            {found.length >= 100 && <p className="pb-2 text-xs text-amber-200">Showing the first 100. Type more of the phone number to narrow it down.</p>}
            {found.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{f.username}</b> · {f.phone_number ?? "no phone"} · {f.email ?? "no email"} · joined {new Date(f.created_at).toLocaleDateString("en-GB")}</span>
                {f.collector_rate !== null ? <span className="text-xs font-bold text-emerald-200">already a sales person ({(Number(f.collector_rate) * 100).toFixed(Number(f.collector_rate) * 100 % 1 ? 1 : 0)}%)</span> : (
                  <form action={setCollectorRate} className="flex items-center gap-2">
                    <input type="hidden" name="userId" value={f.id} />
                    <input name="rate" type="number" step="0.5" min="0" max="20" defaultValue="4" className={`${inputClass} w-20 py-1.5`} />
                    <SubmitButton className={`${primaryButtonClass} sm:w-auto`}>Make sales person</SubmitButton>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`${card} mb-5`}>
        <h2 className="text-base font-extrabold">Add a sales person by phone number</h2>
        <p className="mt-1 text-xs text-mist">Works for a person who has no account yet. When they register with this number and confirm it on Telegram, they become a collector at this rate automatically. If the number already has a confirmed account, it becomes a collector now.</p>
        <form action={inviteCollector} className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-mist">Phone number</span>
            <input name="phone" required type="tel" inputMode="tel" placeholder="0911 223 344" className={inputClass} />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-mist">Commission (%)</span>
            <input name="rate" required type="number" step="0.5" min="0" max="20" defaultValue="4" className={`${inputClass} w-28`} />
          </label>
          <SubmitButton className={`${primaryButtonClass} sm:w-auto`}>Add sales person</SubmitButton>
        </form>
        {invites.length > 0 && (
          <div className="mt-4 divide-y divide-white/5 text-sm">
            {invites.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{i.phone}</b> · {(Number(i.rate) * 100).toFixed(Number(i.rate) * 100 % 1 ? 1 : 0)}% · {i.used_at ? <span className="text-emerald-200">registered, now a collector</span> : <span className="text-amber-200">waiting for them to register</span>}</span>
                {!i.used_at && (
                  <form action={removeCollectorInvite}>
                    <input type="hidden" name="inviteId" value={i.id} />
                    <button className="text-xs font-bold text-rose-300 hover:text-rose-200">Remove</button>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
      </details>

    </AppShell>
  );
}
