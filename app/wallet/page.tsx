import { createClient } from "@/lib/supabase/server";
import { getMe } from "@/lib/me";
import { getCareer } from "@/lib/career";
import { ETB_PER_UNIT, MAX_DEPOSIT_UNITS, MIN_CRYPTO_UNITS, MIN_DEPOSIT_UNITS } from "@/lib/money";
import { getSiteSettings, telegramHandle } from "@/lib/site-settings";
import { TELEGRAM_BOT_USERNAME } from "@/lib/telegram";
import { AppShell } from "@/components/AppShell";
import { CryptoDepositForm, EarlyExitForm, UsdtWithdrawForm, WithdrawForm } from "./WalletForms";
import { SendUnitsForm } from "./SendUnitsForm";
import { MarketChooser } from "./MarketChooser";
import { nowPaymentsEnabled } from "@/lib/nowpayments";
import { cryptoEnabled as auraPayEnabled } from "@/lib/aurapay";

const cryptoEnabled = () => nowPaymentsEnabled() || auraPayEnabled();
import { SendIcon, WalletIcon } from "@/components/icons";
import { getT, getFormats, getUsdRate } from "@/lib/i18n-server";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Wallet · GebetaSoccer" };
export const dynamic = "force-dynamic";

const KIND_LABEL: Record<string, string> = {
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  entry_fee: "Round entry",
  payout: "Winnings",
  refund: "Refund",
  adjustment: "Adjustment",
  subscription: "Gebeta Premium",
  commission: "Sales commission",
  transfer: "Transfer",
  bonus: "Streak bonus",
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-200/15 text-amber-100",
  paid: "bg-emerald-300/15 text-emerald-100",
  rejected: "bg-rose-400/15 text-rose-100",
};
const STATUS_LABEL: Record<string, string> = { pending: "Pending", paid: "Paid", rejected: "Rejected · refunded" };

const CRYPTO_STATUS: Record<string, string> = {
  pending: "Waiting for payment",
  credited: "✅ Added",
  paid_not_credited: "Paid · admin will check",
  expired: "Expired",
  failed: "Failed",
};

export default async function WalletPage({ searchParams }: { searchParams: Promise<{ crypto?: string }> }) {
  const { etbLabel, formatUnits, unitsLabel, formatKickoff } = await getFormats();
  const { crypto } = await searchParams;
  const site = await getSiteSettings();
  const me = await getMe("/wallet");
  const supabase = await createClient();
  const tr = await getT();

  const [{ data: ledger }, { data: withdrawals }] = await Promise.all([
    supabase
      .from("wallet_ledger")
      .select("id, amount_units, kind, reference, created_at, round_id, league_id, rounds(name), leagues(name)")
      .eq("user_id", me.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("withdrawal_requests").select("id, units, payout_phone, status, admin_note, created_at, method, payout_address, payout_network, txid, fee_units").order("created_at", { ascending: false }).limit(10),
  ]);

  // Cash a sales person has handed in for this player that the admin has not confirmed yet (not in the balance until then).
  const { data: waitingData } = await createAdminClient()
    .from("deposit_batch_lines")
    .select("id, units, created_at, deposit_batches!inner(status, collector_id, profiles!deposit_batches_collector_id_fkey(username))")
    .eq("user_id", me.id)
    .eq("status", "pending")
    .eq("deposit_batches.status", "submitted")
    .order("id", { ascending: false })
    .limit(10);
  const waiting = ((waitingData ?? []) as unknown as { id: number; units: number; created_at: string; deposit_batches: { profiles: { username: string } | null } }[]);

  const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
  // Abroad ("USD" market): dollars and crypto instead of birr and receipts. 1 Unit is worth the same in both.
  const isUsd = me.market === "USD";
  const usd = (units: number) => `$${(Math.round(units * site.crypto_usd_per_unit * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const untouched = (ledger ?? []).length === 0 && me.balance_units === 0;

  // What can be withdrawn and sent (null until the 0070 SQL is run)
  const { data: limitsData } = await supabase.rpc("get_my_wallet_limits");
  const limits = limitsData as {
    locked: number; withdrawable: number; sendable: number; left_today: number;
    agent_hold?: { active: boolean; buffer: number; required_stakes: number; stakes_done: number; unlock_at: string | null };
    early_max?: number; early_fee?: number;
  } | null;
  const agent = limits?.agent_hold?.active ? limits.agent_hold : null;
  // One early exit per 7 days (the database enforces it): tell the player in advance, not after a refused tap.
  const lastEarly = ((withdrawals ?? []) as { fee_units?: number; status: string; created_at: string }[])
    .filter((w) => Number(w.fee_units) > 0 && (w.status === "pending" || w.status === "paid"))
    .map((w) => new Date(w.created_at).getTime())
    .sort((x, y) => y - x)[0];
  const earlyBlockedUntil = lastEarly && lastEarly + 7 * 86400000 > Date.now() ? formatKickoff(new Date(lastEarly + 7 * 86400000).toISOString()) : null;
  const halves = (units: number) => Math.max(0, Math.floor(units * 2) / 2);
  const locked = Number(limits?.locked ?? 0);

  // Recent crypto invoices (empty until the 0042 SQL is run)
  const { data: cryptoData } = cryptoEnabled()
    ? await supabase.from("crypto_deposits").select("id, units, usd, status, checkout_url, created_at").order("created_at", { ascending: false }).limit(5)
    : { data: null };
  const cryptoRows = ((cryptoData ?? []) as { id: number; units: number; usd: number; status: string; checkout_url: string | null; created_at: string }[]).filter(
    (c) => c.status !== "failed",
  );

  // Rank per round, so winnings read "Won Week 1 (Rank 1)"
  const rankOf = new Map((await getCareer(me.id)).rounds.map((r) => [r.round_id, r.rank]));
  type Tx = {
    id: number;
    amount_units: number;
    kind: string;
    reference: string | null;
    created_at: string;
    round_id: number | null;
    league_id: number | null;
    rounds: { name: string } | null;
    leagues: { name: string } | null;
  };
  // Challenge names (wallet rows only carry the code in the reference)
  const { data: myCh } = await supabase.rpc("get_my_challenges");
  const chTitle = new Map(((myCh ?? []) as { code: string; title: string }[]).map((c) => [c.code, c.title]));
  const challengeOf = (t: Tx) => {
    const m = (t.reference ?? "").match(/^Challenge (GC-[A-Z0-9]{6})/);
    return m ? { code: m[1], title: chTitle.get(m[1]) ?? m[1] } : null;
  };

  const describe = (t: Tx): { title: string; note: string } => {
    const amt = Number(t.amount_units);
    const ch = challengeOf(t);
    if (ch) {
      if (t.kind === "entry_fee") return { title: tr("Challenge stake: {name}", { name: ch.title }), note: ch.code };
      if (t.kind === "payout") return { title: tr("Won challenge: {name}", { name: ch.title }), note: tr("your stake back + 90% of the other stakes") };
      if (t.kind === "refund") {
        const why = (t.reference ?? "").includes("cancelled") ? "Cancelled" : (t.reference ?? "").includes("called off") ? "Matches called off" : "Nobody joined";
        return { title: tr("Challenge refund: {name}", { name: ch.title }), note: tr(why) };
      }
    }
    const round = t.rounds?.name ?? (t.round_id ? tr("Round {n}", { n: t.round_id }) : "");
    const league = t.leagues?.name;
    switch (t.kind) {
      case "deposit":
        if ((t.reference ?? "").startsWith("Crypto deposit")) return { title: tr("Crypto deposit"), note: (t.reference ?? "").replace(/^Crypto deposit ?·? ?/, "") };
        return { title: tr("Telegram deposit"), note: (t.reference ?? "").replace(/^Telegram deposit ?·? ?/, "") };
      case "entry_fee": {
        const slip = (t.reference ?? "").match(/^Slip #(\d+)/);
        if (league) return { title: tr("Joined league {name}", { name: league }), note: tr("Entry fee") };
        return slip ? { title: tr("Bet placed: {name} (Slip #{n})", { name: round, n: slip[1] }), note: tr("Entry fee · no refunds") } : { title: round ? tr("Joined {name}", { name: round }) : tr("Game entry"), note: round ? tr("Entry fee") : (t.reference ?? "") };
      }
      case "payout": {
        if (league) {
          const m = (t.reference ?? "").match(/\(Rank (\d+)\)/);
          return { title: `${tr("Won league {name}", { name: league })}${m ? ` (${tr("Rank {n}", { n: m[1] })})` : ""}`, note: tr("your fee back + 70% of the other fees") };
        }
        const slipWin = (t.reference ?? "").match(/^Slip #(\d+) winnings \(Rank (\d+)\)/);
        if (slipWin) return { title: tr("Won {name} (Slip #{slip}, Rank {rank})", { name: round, slip: slipWin[1], rank: slipWin[2] }), note: tr("Prize money") };
        const r = t.round_id ? rankOf.get(t.round_id) : null;
        // games (Quiz Royale, Survivor, Chess...) have no round: their own wallet text says what was won
        if (!round) return { title: tr("Winnings"), note: t.reference ?? "" };
        return { title: `${tr("Won {name}", { name: round })}${r ? ` (${tr("Rank {n}", { n: r })})` : ""}`, note: tr("Prize money") };
      }
      case "withdrawal":
        return { title: (t.reference ?? "Withdrawal").replace("Withdrawal request", tr("Withdrawal")).replace(/^Withdrawal\b/, tr("Withdrawal")), note: tr("On hold until sent to your Telebirr") };
      case "refund":
        return { title: tr("Refund"), note: t.reference ?? "" };
      case "transfer": {
        const name = (t.reference ?? "").replace(/^(Sent to|Received from) /, "");
        return amt > 0
          ? { title: tr("Received from {name}", { name }), note: tr("From a friend") }
          : { title: tr("Sent to {name}", { name }), note: tr("To a friend") };
      }
      case "adjustment":
        return { title: tr(amt > 0 ? "Added by admin" : "Deducted by admin"), note: t.reference ?? "" };
      case "commission":
        return { title: tr("Sales commission"), note: (t.reference ?? "").replace(/^Sales commission ?· ?/, "") };
      default:
        return { title: tr(KIND_LABEL[t.kind] ?? t.kind), note: t.reference ?? "" };
    }
  };

  return (
    <AppShell title="Wallet" next="/wallet">
      {crypto === "paid" && (
        <p className="mb-4 rounded-2xl border border-emerald-300/25 bg-emerald-300/10 px-4 py-3 text-sm text-emerald-100">
          ✅ {tr("Thank you! Your crypto payment was sent. Your Units are added automatically once the blockchain confirms it (usually a few minutes).")}
        </p>
      )}
      {/* Balance */}
      <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-lilac/20 bg-gradient-to-br from-[#2f7d17] via-card to-ink p-7">
        <div className="animate-glow pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-lilac/30 blur-3xl" />
        <p className="relative flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-lilac"><WalletIcon size={14} /> {tr("Balance")}</p>
        <p className="relative mt-2 text-5xl font-extrabold tracking-tight">{unitsLabel(me.balance_units)}</p>
        <p className="relative mt-1 text-lg text-mist">({isUsd ? usd(me.balance_units) : etbLabel(me.balance_units)})</p>
        <p className="relative mt-3 text-xs text-mist/80">{isUsd ? tr("1 Unit = {n} USD", { n: site.crypto_usd_per_unit }) : tr("1 Unit = {n} ETB", { n: ETB_PER_UNIT })}</p>
      </section>

      {waiting.length > 0 && (
        <section className="mb-5 rounded-[2rem] border border-amber-300/25 bg-amber-300/[0.05] p-5">
          <h2 className="text-sm font-extrabold uppercase tracking-widest text-amber-200">{tr("Waiting for the admin")}</h2>
          <div className="mt-2 divide-y divide-white/5 text-sm">
            {waiting.map((w) => (
              <p key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{tr("Cash from your sales person {name}", { name: w.deposit_batches.profiles?.username ?? "" })}</span>
                <b>+{unitsLabel(Number(w.units))} ({etbLabel(Number(w.units))})</b>
              </p>
            ))}
          </div>
          <p className="mt-1 text-xs text-mist">{tr("It is added to your balance when the admin confirms the cash. You will get a message.")}</p>
        </section>
      )}

      {untouched && <MarketChooser market={me.market} />}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Deposit — manual via Telegram (Ethiopia only) */}
        {!isUsd && (
        <section className={card}>
          <h2 className="text-lg font-extrabold">{tr("Add funds")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-mist">
            {tr("To add funds, send a minimum of {min} ETB ({minUnits} Units) and a maximum of {max} ETB ({maxUnits} Units) by Telebirr or CBE, then send a photo of the receipt to our Telegram bot. Once confirmed, your balance will update here.", { min: MIN_DEPOSIT_UNITS * ETB_PER_UNIT, minUnits: MIN_DEPOSIT_UNITS, max: (MAX_DEPOSIT_UNITS * ETB_PER_UNIT).toLocaleString("en-US"), maxUnits: MAX_DEPOSIT_UNITS })}
          </p>
          <dl className="mt-4 space-y-3 rounded-2xl border border-lilac/20 bg-ink/60 p-4 text-sm">
            <div>
              <dt className="text-mist">{tr("Telebirr number")}</dt>
              <dd className="mt-0.5 select-all text-lg font-extrabold">{site.deposit_telebirr}</dd>
            </div>
            <div>
              <dt className="text-mist">{tr("CBE account number")}</dt>
              <dd className="mt-0.5 select-all break-all text-lg font-extrabold">{site.deposit_cbe}</dd>
            </div>
            {site.deposit_name && (
              <div>
                <dt className="text-mist">{tr("Name on the account")}</dt>
                <dd className="mt-0.5 font-bold">{site.deposit_name}</dd>
              </div>
            )}
          </dl>
          <p className="mt-2 text-xs text-mist/80">{tr("Send only to the numbers shown here. We never ask for your PIN or password.")}</p>
          <div className="mt-4 rounded-2xl bg-ink/60 p-4 text-sm">
            <p className="text-mist">{tr("Quote your username when you message us:")}</p>
            <p className="mt-1 text-lg font-extrabold text-lilac-soft">{me.username}</p>
          </div>
          {TELEGRAM_BOT_USERNAME && (
            <a
              href={`https://t.me/${TELEGRAM_BOT_USERNAME}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#2aabee] px-6 py-3.5 text-sm font-bold uppercase tracking-wider text-white hover:brightness-110 sm:mr-3 sm:w-auto"
            >
              🧾 {tr("Send the receipt photo")}
            </a>
          )}
          <a
            href={site.telegram_support}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-lilac px-6 py-3.5 text-sm font-bold uppercase tracking-wider text-ink shadow-lg shadow-lilac/20 transition hover:bg-lilac-soft sm:w-auto"
          >
            <SendIcon size={16} /> {tr("Message {name}", { name: telegramHandle(site.telegram_support) })}
          </a>
        </section>
        )}

        {/* Deposit — crypto (NOWPayments, automatic) */}
        {cryptoEnabled() && (
          <section className={card}>
            <h2 className="text-lg font-extrabold">{tr("Pay with crypto")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-mist">
              {tr("Outside Ethiopia? Pay with USDT, TON, BTC or another coin. No need to message anyone: your balance updates by itself.")}
            </p>
            <div className="mt-4">
              <CryptoDepositForm usdPerUnit={site.crypto_usd_per_unit} min={MIN_CRYPTO_UNITS} max={MAX_DEPOSIT_UNITS} />
            </div>
            {cryptoRows.length > 0 && (
              <ul className="mt-4 space-y-1.5 text-xs">
                {cryptoRows.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 rounded-xl bg-ink/50 px-3 py-2">
                    <span className="text-mist">
                      {formatKickoff(c.created_at)} · {tr("{n} Units", { n: c.units })} · ${c.usd}
                    </span>
                    {c.status === "pending" && c.checkout_url ? (
                      <a href={c.checkout_url} className="font-bold text-lilac">{tr("Pay now")} →</a>
                    ) : (
                      <span className="font-bold text-white">{tr(CRYPTO_STATUS[c.status] ?? c.status)}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Send Units to a friend */}
        {limits && (
          <section className={card}>
            <h2 className="text-lg font-extrabold">{tr("Send Units to a friend")}</h2>
            <p className="mt-3 text-sm leading-relaxed text-mist">
              {tr("Top up a friend from your balance. If they pay you in cash, take the cash in person: GebetaSoccer only moves the Units.")}
            </p>
            <div className="mt-5">
              <SendUnitsForm maxUnits={halves(Number(limits.sendable))} leftToday={Number(limits.left_today)} usdRate={await getUsdRate()} />
            </div>
          </section>
        )}

        {/* Withdraw: abroad players are paid in crypto by our admin */}
        {isUsd ? (
        <section className={card}>
          <h2 className="text-lg font-extrabold">{tr("Withdraw")}</h2>
          <p className="mt-3 text-sm leading-relaxed text-mist">
            {tr("Winnings are paid in USDT. The Units are taken from your balance straight away and held for you while we send it.")}
          </p>
          {locked > 0 && (
            <p className="mt-3 rounded-2xl bg-ink/60 p-4 text-sm text-mist">
              {tr("{units} Units sent by a friend must be played before they can be withdrawn.", { units: locked })}
            </p>
          )}
          <div className="mt-5">
            <UsdtWithdrawForm maxUnits={halves(limits ? Number(limits.withdrawable) : me.balance_units - 1)} usdPerUnit={site.crypto_usd_per_unit} />
          </div>
        </section>
        ) : (
        <section className={card}>
          <h2 className="text-lg font-extrabold">{tr("Withdraw")}</h2>
          <p className="mt-3 text-sm text-mist">
            {tr("The units are taken from your balance straight away and held for you, so they can't be spent while the admin sends your cash.")}
          </p>
          {agent ? (
            <div className="mt-3 space-y-4">
              <div className="rounded-2xl bg-ink/60 p-4 text-sm text-mist">
                <p className="font-semibold text-white">{tr("Your agent deposit is locked for now")}</p>
                <p className="mt-1">
                  {tr("To unlock your balance: play {left} more Units of games ({done} of {need} Units played so far) and wait until {date}.", {
                    left: Math.max(0, Math.ceil((Number(agent.required_stakes) - Number(agent.stakes_done)) * 100) / 100).toLocaleString("en-US"),
                    done: Number(agent.stakes_done).toLocaleString("en-US"),
                    need: Number(agent.required_stakes).toLocaleString("en-US"),
                    date: agent.unlock_at ? formatKickoff(agent.unlock_at) : "-",
                  })}
                </p>
                <p className="mt-1">{tr("You can still play with it at any time.")}</p>
              </div>
              <EarlyExitForm
                defaultPhone={me.phone_number?.replace("+251", "0") ?? ""}
                maxUnits={halves(Number(limits?.early_max ?? 0))}
                fee={Number(limits?.early_fee ?? 0.06)}
                blockedUntil={earlyBlockedUntil}
              />
            </div>
          ) : (
            <>
              {locked > 0 && (
                <p className="mt-3 rounded-2xl bg-ink/60 p-4 text-sm text-mist">
                  {tr("{units} Units sent by a friend must be played before they can be withdrawn.", { units: locked })}
                </p>
              )}
              <div className="mt-5">
                <WithdrawForm
                  defaultPhone={me.phone_number?.replace("+251", "0") ?? ""}
                  maxUnits={halves(limits ? Number(limits.withdrawable) : me.balance_units - 1)}
                  locked={locked > 0}
                />
              </div>
            </>
          )}
        </section>
        )}
      </div>

      {/* Withdrawal requests */}
      {(withdrawals ?? []).length > 0 && (
        <section className={`${card} mt-5`}>
          <h2 className="mb-3 text-lg font-extrabold">{tr("Withdrawal requests")}</h2>
          <div className="divide-y divide-white/5">
            {((withdrawals ?? []) as { id: number; units: number; payout_phone: string | null; status: string; admin_note: string | null; created_at: string; method?: string; payout_address?: string | null; payout_network?: string | null; txid?: string | null; fee_units?: number }[]).map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <p className="font-semibold">{formatUnits(Number(w.units))}</p>
                  {Number(w.fee_units) > 0 && <p className="text-xs text-mist">{tr("Early-exit fee {fee} Units", { fee: Number(w.fee_units).toLocaleString("en-US") })}</p>}
                  <p className="text-xs text-mist">
                    {w.method === "usdt" ? `USDT ${w.payout_network} · ${(w.payout_address ?? "").slice(0, 6)}…${(w.payout_address ?? "").slice(-4)}` : tr("To {phone}", { phone: w.payout_phone ?? "" })} · {formatKickoff(w.created_at)}
                  </p>
                  {w.txid && <p className="break-all text-xs text-mist">Tx {w.txid}</p>}
                  {w.admin_note && <p className="text-xs text-mist">{tr("Note:")} {w.admin_note}</p>}
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_STYLE[w.status] ?? "bg-white/10"}`}>{tr(STATUS_LABEL[w.status] ?? w.status)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* History */}
      <section className={`${card} mt-5`}>
        <h2 className="mb-3 text-lg font-extrabold">{tr("History")}</h2>
        {(ledger ?? []).length === 0 ? (
          <p className="text-sm text-mist">{tr("No transactions yet.")}</p>
        ) : (
          <div className="divide-y divide-white/5">
            {((ledger ?? []) as unknown as Tx[]).map((t) => {
              const amt = Number(t.amount_units);
              const d = describe(t);
              return (
                <div key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold">{d.title}</p>
                    <p className="truncate text-xs text-mist">
                      {formatKickoff(t.created_at)}
                      {d.note ? ` · ${d.note}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`font-extrabold ${amt > 0 ? "text-emerald-200" : "text-rose-200"}`}>
                      {amt > 0 ? "+" : "−"}{unitsLabel(Math.abs(amt))}
                    </p>
                    <p className="text-xs text-mist">({isUsd ? usd(Math.abs(amt)) : etbLabel(Math.abs(amt))})</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </AppShell>
  );
}
