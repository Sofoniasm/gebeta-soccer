import Link from "next/link";
import { requireAdminId } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { ETB_PER_UNIT } from "@/lib/money";
import { AppShell } from "@/components/AppShell";
import { Banner, inputClass, primaryButtonClass, secondaryButtonClass } from "@/components/ui";
import { SubmitButton } from "../SubmitButton";
import { inviteCollector, rejectBatch, removeCollectorInvite, setCollectorRate } from "../actions";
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

      <section className={`${card} mb-5`}>
        <h1 className="text-lg font-extrabold">Collector batches</h1>
        <p className="mt-2 text-sm text-mist">
          Each sales person sends you one payment for a list of players. Check the money on your own Telebirr or CBE account, find the sales person&apos;s name below, and press Approve: every player is credited at once and the commission is worked out for you.
        </p>
        <p className="mt-3 text-sm"><b>{waiting.length}</b> waiting · <b>{etb(waitingTotal)}</b> to check</p>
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
            <p className="mt-1 text-xs text-mist">{b.reference ? <>Reference <b className="text-white">{b.reference}</b> · </> : null}Commission rate {((b.profiles?.collector_rate ?? 0) * 100).toFixed(1)}% = {etb(Math.floor(total(b) * Number(b.profiles?.collector_rate ?? 0) * 100) / 100)}</p>
            <p className="mt-2 text-xs text-mist">
              {b.deposit_batch_lines.length} players
              {receiptUrl.get(b.id) ? <> · receipt: <a href={receiptUrl.get(b.id)} target="_blank" rel="noopener noreferrer" className="font-semibold text-lilac underline">open photo</a></> : null}
            </p>
            <BatchApproveForm
              batchId={b.id}
              collector={b.profiles?.username ?? "the collector"}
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

      {todayRows.length > 0 && (
        <section className={`${card} mb-5`}>
          <h2 className="text-base font-extrabold">Approved today, by sales person</h2>
          <div className="mt-2 divide-y divide-white/5 text-sm">
            {todayRows.map((r) => (
              <div key={r.name} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <b>{r.name}</b>
                <span>{r.n} batch{r.n === 1 ? "" : "es"} · <b>{etb(r.units)}</b> · commission {etb(r.commission)}</span>
              </div>
            ))}
          </div>
        </section>
      )}


      <h2 className="mb-3 mt-8 text-xs font-bold uppercase tracking-widest text-lilac">Sales people: add, find, remove</h2>
      <section className={`${card} mb-5`}>
        <h2 className="text-base font-extrabold">Sales people ({collectors.length})</h2>
        {collectors.length === 0 ? <p className="mt-2 text-sm text-mist">No sales people yet.</p> : (
          <div className="mt-2 divide-y divide-white/5 text-sm">
            {collectors.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><b>{c.username}</b> · {c.phone_number ?? "no phone"} · {(Number(c.collector_rate) * 100).toFixed(Number(c.collector_rate) * 100 % 1 ? 1 : 0)}%</span>
                <form action={setCollectorRate} className="flex items-center gap-2">
                  <input type="hidden" name="userId" value={c.id} />
                  <input type="hidden" name="rate" value="" />
                  <button className="text-xs font-bold text-rose-300 hover:text-rose-200">Remove</button>
                </form>
              </div>
            ))}
          </div>
        )}
      </section>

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

    </AppShell>
  );
}
