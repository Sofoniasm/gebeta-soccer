import { testRoundIds } from "@/lib/rounds";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { unitsToEtb } from "@/lib/money";
import { getT, getFormats } from "@/lib/i18n-server";
import { TrophyIcon } from "./icons";

interface Winner { round_id: number; username: string; slip_no: number; units: number; points: number }

/** Last settled rounds: pool, slips and who won (there is always a winner when anyone played). Public, for trust. */
export async function RecentWinners({ limit = 3 }: { limit?: number }) {
  const { formatEtb, formatKickoff } = await getFormats();
  const supabase = await createClient();
  const t = await getT();
  const { data: rounds } = await supabase
    .from("rounds")
    .select("id, name, settled_at")
    .eq("status", "settled")
    .order("settled_at", { ascending: false })
    .limit(limit + 5);
  const all = (rounds ?? []) as { id: number; name: string; settled_at: string | null }[];
  const test = await testRoundIds(supabase, all.map((r) => r.id));
  const list = all.filter((r) => !test.has(r.id)).slice(0, limit);
  if (list.length === 0) return null;

  const [{ data: w }, pools] = await Promise.all([
    supabase.rpc("get_round_winners", { p_round_ids: list.map((r) => r.id) }),
    Promise.all(list.map((r) => supabase.rpc("get_round_pool", { p_round_id: r.id }).maybeSingle())),
  ]);
  const winners = ((w ?? []) as Winner[]).map((x) => ({ ...x, units: Number(x.units), points: Number(x.points) }));

  return (
    <section className="mt-6 rounded-[2rem] border border-white/5 bg-card/60 p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <TrophyIcon size={18} /> {t("Recent winners")}
      </h2>
      <ul className="mt-3 divide-y divide-white/5">
        {list.map((r, i) => {
          const p = (pools[i]?.data ?? {}) as { entrants?: number; players?: number; pool_units?: number };
          const slips = Number(p.entrants ?? 0);
          const won = winners.filter((x) => x.round_id === r.id);
          return (
            <li key={r.id} className="py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold text-white">{r.name}</p>
                <p className="text-xs text-mist">
                  {slips === 1 ? t("1 slip") : t("{n} slips", { n: slips })} · {Number(p.players ?? 0) === 1 ? t("1 player") : t("{n} players", { n: Number(p.players ?? 0) })} · {t("pool {amount}", { amount: formatEtb(unitsToEtb(Number(p.pool_units ?? 0))) })}
                  {r.settled_at ? ` · ${t("settled {time} EAT", { time: formatKickoff(r.settled_at) })}` : ""}
                </p>
              </div>
              {won.length > 0 ? (
                <ul className="mt-1.5 space-y-1">
                  {won.map((x) => (
                    <li key={`${x.username}-${x.slip_no}`} className="text-sm text-mist">
                      🏆 <b className="text-white">{x.username}</b>
                      {x.slip_no > 1 ? ` (${t("Slip #{n}", { n: x.slip_no })})` : ""} · {t("{n} pts", { n: x.points })} ·{" "}
                      <b className="text-emerald-200">{t("won {amount}", { amount: formatEtb(unitsToEtb(x.units)) })}</b>
                      {slips > won.length ? ` · ${t("beat {n} other slips", { n: slips - won.length })}` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-sm text-mist">{t("No winner this round.")}</p>
              )}
            </li>
          );
        })}
      </ul>
      <Link href="/results" className="mt-2 inline-block text-xs font-bold uppercase tracking-wider text-lilac hover:text-lilac-soft">
        {t("My results")} →
      </Link>
    </section>
  );
}
