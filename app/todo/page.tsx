import { createClient } from "@/lib/supabase/server";
import { STREAK_BONUS_EVERY, STREAK_BONUS_UNITS, STREAK_START, stakedDates, weekStreak } from "@/lib/streak";
import { isFreeRound } from "@/lib/free-round";
import type { T } from "@/lib/i18n/app";
import { getT, getFormats, getLang } from "@/lib/i18n-server";
import Link from "next/link";
import { getMe } from "@/lib/me";
import { getTodo } from "@/lib/todo";
import { AppShell } from "@/components/AppShell";
import { MatchLine, groupByDay } from "@/components/MatchLine";
import { CheckIcon } from "@/components/icons";

export const metadata = { title: "To-do · GebetaSoccer" };
export const dynamic = "force-dynamic";

/** "in 3h 20m" / "in 2 days" */
function until(iso: string, t: T): string {
  const ms = new Date(iso).getTime() - Date.now();
  const h = Math.floor(ms / 3600_000);
  if (h >= 48) return t("in {n} days", { n: Math.floor(h / 24) });
  if (h >= 1) return t("in {h}h {m}m", { h, m: Math.floor((ms % 3600_000) / 60_000) });
  return t("in {n} min", { n: Math.max(1, Math.floor(ms / 60_000)) });
}

export default async function TodoPage() {
  const lang = await getLang();
  const { formatUnits } = await getFormats();
  const me = await getMe("/todo");
  const todo = await getTodo();
  const t = await getT();
  const nothing = todo.join.length === 0 && todo.picks.length === 0;
  // Only paid rounds count: a free slip writes no entry fee.
  const { data: fees } = await (await createClient()).from("wallet_ledger").select("slip_id, amount_units, kind, created_at").eq("user_id", me.id).in("kind", ["entry_fee", "refund"]).not("slip_id", "is", null).gte("created_at", STREAK_START).order("created_at", { ascending: false }).limit(1000);
  const streak = weekStreak(stakedDates(fees ?? []));

  return (
    <AppShell title="To-do" next="/todo">
      {streak.weeks > 0 && (
        <p className="mb-4 rounded-2xl border border-amber-200/20 bg-amber-200/5 p-4 text-sm font-bold">
          🔥 {t("Weekly streak: {n}", { n: streak.weeks })}
          {!streak.playedThisWeek && <span className="ml-2 font-normal text-mist">{t("Join a round this week to keep it.")}</span>}
          <span className="mt-1 block text-xs font-normal text-mist">{t("Every {n}th week in a row earns {units} Unit, counted when the round finishes. Play it before withdrawing it.", { n: STREAK_BONUS_EVERY, units: STREAK_BONUS_UNITS })}</span>
        </p>
      )}
      {nothing ? (
        <div className="rounded-[2rem] border border-emerald-300/20 bg-emerald-300/5 p-10 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-300/15 text-emerald-200">
            <CheckIcon size={24} />
          </span>
          <p className="mt-3 text-lg font-bold">{t("All done!")}</p>
          <p className="mt-1 text-sm text-mist">{t("You've placed a slip in every open round. Want another go? You can add more slips on the Predict page until the first kickoff.")}</p>
          <Link href="/fixtures" className="mt-5 inline-block text-xs font-bold uppercase tracking-wider text-lilac hover:text-lilac-soft">
            {t("See upcoming fixtures")} →
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {todo.join.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 rounded-[2rem] border border-lilac/30 bg-gradient-to-br from-lilac/15 to-transparent p-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">{t("Place your slip · closes {when}", { when: until(r.lockAt, t) })}</p>
                <p className="text-xl font-extrabold">{r.name}</p>
                <p className="text-sm text-mist">
                  {t("Entry {fee} · your balance {balance}", { fee: isFreeRound(r) ? t("Free") : formatUnits(Number(r.entry_fee_units)), balance: formatUnits(me.balance_units) })}
                </p>
              </div>
              <Link href={`/dashboard?round=${r.id}`} className="rounded-full bg-lilac px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-lilac-soft">
                {t("Fill my slip")} →
              </Link>
            </div>
          ))}

          {todo.picks.length > 0 && (
            <section>
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-extrabold">
                  {t("{n} picks needed", { n: todo.picks.length })}
                </h2>
                <Link href="/dashboard" className="text-xs font-bold uppercase tracking-wider text-lilac hover:text-lilac-soft">
                  {t("Make picks")} →
                </Link>
              </div>
              <div className="space-y-5">
                {groupByDay(todo.picks.map((p) => p.match), lang).map((g) => (
                  <div key={g.key}>
                    <p className="mb-2 px-1 text-xs font-bold uppercase tracking-[0.15em] text-lilac">{g.label}</p>
                    <div className="space-y-2">
                      {g.matches.map((m) => (
                        <MatchLine
                          key={m.id}
                          m={m}
                          right={<span className="font-bold text-rose-200">{until(m.kickoff_at, t)}</span>}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <p className="mt-4 rounded-2xl border border-white/5 bg-card/50 p-4 text-xs text-mist">
                {t("Forgot a match? You'll get a default pick (the most popular score among other players), so you never score zero just for missing it. Your own pick is always better!")}
              </p>
            </section>
          )}
        </div>
      )}
    </AppShell>
  );
}
