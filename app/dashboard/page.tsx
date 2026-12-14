import { PODIUM_MIN_PLAYERS } from "@/lib/podium";
import { inviteLink } from "@/lib/referrals";
import { SITE_URL } from "@/lib/site";
import { freeMinPlayers, isFreeRound } from "@/lib/free-round";
import { BeatLastWeek, PromoBanner, TopMatches, type ListedMatch } from "@/components/PromoBlocks";
import { pickTopMatches } from "@/lib/top-matches";
import { getLang, getFormats, getUsdRate } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n/app";
import { marketInfo, roundEmoji } from "@/lib/markets";
import Link from "next/link";
import { ChannelBanner } from "@/components/ChannelBanner";
import { QuickActions } from "@/components/QuickActions";
import { LiveRefresh } from "@/components/LiveRefresh";
import { createClient } from "@/lib/supabase/server";
import { getMe } from "@/lib/me";
import { getActiveRounds, getCurrentRound, getRoundMatches, getRoundPool } from "@/lib/rounds";
import { unitsToEtb, DEFAULT_HOUSE_CUT } from "@/lib/money";
import { myPrize, myWinUnits, playersLabel, slipBreakdown, winFromOthersUnits, WAITING_MESSAGE } from "@/lib/solo";
import { AppShell } from "@/components/AppShell";
import { Countdown } from "@/components/Countdown";
import PredictionBoard, { type SlipData } from "./PredictionBoard";
import { ClockIcon, TrophyIcon, UsersIcon } from "@/components/icons";
import { getTodo, picksNeededWithin } from "@/lib/todo";
import { MatchLine, PointsChip, groupByDay } from "@/components/MatchLine";
import type { MatchRow } from "@/lib/rounds";
import { calculateMatchPoints } from "@/lib/scoring";
import { RecentWinners } from "@/components/RecentWinners";
import { CrowdPicks } from "@/components/CrowdPicks";
import { getMyPremium } from "@/lib/premium";
import { formChances, getForm, type Chances } from "@/lib/form";
import { getMatchesCrowd } from "@/lib/crowd";
import { MAX_ROUND_MATCHES, MIN_ROUND_MATCHES, slotHours, slotInfo, splitRoundName, type Slot } from "@/lib/round-slots";

export const metadata = { title: "Predict · GebetaSoccer" };
export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string; round?: string; new?: string }> }) {
  const { etbLabel, formatUnits, formatEtb, formatKickoff } = await getFormats();
  const me = await getMe("/dashboard");
  const supabase = await createClient();
  const { tab: tabParam, round: roundParam, new: newSlip } = await searchParams;
  const tab = tabParam === "results" ? "results" : "upcoming";
  const todo = await getTodo();
  const lang = await getLang();
  const t = makeT(lang);

  // Only an open/in-progress round is "active". A settled one moves to Results.
  // Daily rounds: several can be open at once; ?round=<id> picks one (default: closing soonest).
  const active = await getActiveRounds(supabase, { includeTest: me.is_admin, market: me.market });
  const round = active.find((r) => String(r.id) === roundParam) ?? active[0] ?? null;
  const current = round ? null : await getCurrentRound(supabase, { includeTest: me.is_admin, market: me.market });
  const lastSettled = current?.status === "settled" ? current : null;
  // The front page shows the best matches of every open round (until the player opens a round or a slip).
  const showFront = !roundParam && !newSlip && tab === "upcoming";
  const openIds = active.filter((r) => r.bettable).map((r) => r.id);
  // None of these depends on another: ask the database for all of them at once, not one after another.
  const [matches, poolEntries, slipRes, leagueRes, premiumInfo, frontRes] = await Promise.all([
    round ? getRoundMatches(supabase, round.id) : Promise.resolve([] as Awaited<ReturnType<typeof getRoundMatches>>),
    // Pool of every open round: the round chips show how many players are in each.
    Promise.all(active.map(async (r) => [r.id, await getRoundPool(supabase, r.id)] as const)),
    round
      ? supabase.from("slips").select("id, slip_no, slip_picks(match_id, home, away, points_earned)").eq("round_id", round.id).eq("user_id", me.id).order("slip_no")
      : Promise.resolve({ data: null }),
    round
      ? supabase.from("league_members").select("leagues!inner(name, round_id)").eq("user_id", me.id).eq("status", "active").eq("leagues.round_id", round.id)
      : Promise.resolve({ data: null }),
    getMyPremium(supabase, me.id),
    showFront && openIds.length > 0
      ? supabase
          .from("matches")
          .select("id, round_id, home_team, away_team, kickoff_at, competition, home_crest, away_crest")
          .in("round_id", openIds)
          .eq("status", "scheduled")
          .gt("kickoff_at", new Date().toISOString())
          .limit(60)
      : Promise.resolve({ data: null }),
  ]);
  const pools = new Map(poolEntries);
  const pool = round ? pools.get(round.id) ?? null : null;

  let leagueNames: string[] = [];
  let slips: SlipData[] = [];
  if (round) {
    slips = ((slipRes.data ?? []) as unknown as {
      id: number;
      slip_no: number;
      slip_picks: { match_id: number; home: number; away: number; points_earned: number | null }[];
    }[]).map((sl) => ({
      id: sl.id,
      slip_no: sl.slip_no,
      picks: Object.fromEntries(
        sl.slip_picks.map((p) => [p.match_id, { home: p.home, away: p.away, points: p.points_earned === null ? null : Number(p.points_earned) }]),
      ),
    }));
    leagueNames = ((leagueRes.data ?? []) as unknown as { leagues: { name: string } }[]).map((l) => l.leagues.name);
  }
  // A player with slips never sees their own stakes as a prize from others.
  const free = !!round && isFreeRound(round);
  const mine = !free && round && pool && slips.length > 0
    ? (() => {
        // Only OTHER players' slips count as winnings; your own stake comes back on top.
        const fee = Number(round.entry_fee_units);
        const fromOthers = winFromOthersUnits(Math.max(0, pool.entrants - slips.length) * fee, Number(round.house_cut));
        return myPrize(fee + fromOthers, fee, pool.players - 1);
      })()
    : null;

  // The full picture for a bettor with slips in this round (only once someone else is in).
  const breakdown = round && pool && mine?.kind === "prize"
    ? slipBreakdown(Number(round.entry_fee_units), slips.length, pool.entrants, Number(round.house_cut))
    : null;

  // The whole round locks at its first kickoff.
  const kickoffs = matches.filter((m) => !["postponed", "cancelled"].includes(m.status)).map((m) => new Date(m.kickoff_at).getTime());
  const lockAt = kickoffs.length ? new Date(Math.min(...kickoffs)).toISOString() : null;
  const bettable = !!round && round.status === "open" && matches.length >= MIN_ROUND_MATCHES && matches.length <= MAX_ROUND_MATCHES && !!lockAt && new Date(lockAt).getTime() > Date.now();

  // ---- Live & Results: matches that kicked off in the last 14 days
  let recent: MatchRow[] = [];
  const myPick = new Map<number, { h: number; a: number; pts: number | null; def: boolean }>();
  if (tab === "results") {
    const { data: rec } = await supabase
      .from("matches")
      .select("*")
      .lte("kickoff_at", new Date().toISOString())
      .gte("kickoff_at", new Date(Date.now() - 14 * 86_400_000).toISOString())
      .not("round_id", "is", null)
      .order("kickoff_at", { ascending: false })
      .limit(60);
    recent = (rec ?? []) as MatchRow[];
    if (recent.length) {
      const { data: mp } = await supabase
        .from("predictions")
        .select("match_id, predicted_home_score, predicted_away_score, points_earned, is_default")
        .eq("user_id", me.id)
        .in("match_id", recent.map((m) => m.id));
      for (const p of (mp ?? []) as { match_id: number; predicted_home_score: number; predicted_away_score: number; points_earned: number | null; is_default: boolean }[]) {
        const m = recent.find((x) => x.id === p.match_id)!;
        const pts =
          p.points_earned !== null
            ? Number(p.points_earned)
            : m.status === "finished" && m.actual_home_score !== null && m.actual_away_score !== null
              ? calculateMatchPoints(p.predicted_home_score, p.predicted_away_score, m.actual_home_score, m.actual_away_score)
              : null;
        myPick.set(p.match_id, { h: p.predicted_home_score, a: p.predicted_away_score, pts, def: p.is_default });
      }
    }
  }


  const premium = premiumInfo.active;
  // Team form (last 5 results) on every pick card; Premium also gets a rough result guide.
  // Other players' picks are a Premium feature: free players never get them.
  const [form, crowd] = matches.length
    ? await Promise.all([
        getForm(supabase, matches.flatMap((m) => [m.home_team, m.away_team])),
        premium ? getMatchesCrowd(supabase, matches.map((m) => m.id)) : Promise.resolve({}),
      ])
    : [{}, {}];
  const chances: Record<number, Chances> = {};
  if (premium) {
    for (const m of matches) {
      const c = formChances(form[m.home_team] ?? [], form[m.away_team] ?? []);
      if (c) chances[m.id] = c;
    }
  }

  // Nothing open: show the next matches so the page is never empty.
  let upcoming: MatchRow[] = [];
  if (!round && tab !== "results") {
    const { data: up } = await supabase
      .from("matches")
      .select("*")
      .eq("status", "scheduled")
      .gt("kickoff_at", new Date().toISOString())
      .order("kickoff_at", { ascending: true })
      .limit(5);
    upcoming = (up ?? []) as MatchRow[];
  }

  // The "front page" of the app (its matches were fetched above with everything else).
  const topTen: (ListedMatch & { round_id: number })[] = frontRes.data ? pickTopMatches(frontRes.data as (ListedMatch & { round_id: number })[], 10) : [];
  const potRound = round && !free ? round : (active.find((r) => !isFreeRound(r)) ?? null);
  const frontPot = potRound ? unitsToEtb(pools.get(potRound.id)?.prize_fund_units ?? 0) : 0;
  const frontPct = Math.round((1 - (round ? Number(round.house_cut) : DEFAULT_HOUSE_CUT)) * 100);

  return (
    <AppShell next="/dashboard">
      {showFront && (
        <div className="mb-5 space-y-4">
          <PromoBanner lang={lang} href={round ? `/dashboard?round=${round.id}#slip` : "/fixtures"} potEtb={frontPot} prizePct={frontPct} usdRate={await getUsdRate()} />
          <BeatLastWeek lang={lang} href={round ? `/dashboard?round=${round.id}#slip` : "/leaderboard"} />
          <TopMatches lang={lang} matches={topTen} hrefFor={(m) => `/dashboard?round=${(m as ListedMatch & { round_id: number }).round_id}#slip`} />
        </div>
      )}
      {active.length > 1 && (
        <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {active.map((r) => {
            const on = r.id === round?.id;
            return (
              <Link
                key={r.id}
                href={`/dashboard?round=${r.id}`}
                className={`shrink-0 rounded-2xl border px-4 py-2.5 ${on ? "border-lilac bg-lilac/15" : "border-white/10 bg-card/60 hover:border-white/30"}`}
              >
                <span className="block max-w-[13rem] truncate text-sm font-extrabold">
                  {roundEmoji(r.auto_slot) ? `${roundEmoji(r.auto_slot)} ` : ""}
                  {r.name}
                </span>
                <span className={`block text-[11px] ${r.bettable ? "text-emerald-200" : "text-mist"}`}>
                  {r.bettable && r.lock_at ? t("Open · locks {time} EAT", { time: formatKickoff(r.lock_at) }) : t("In play")}
                </span>
                <span className="block text-[11px] font-bold text-white/80">
                  {(() => {
                    const n = pools.get(r.id)?.players ?? 0;
                    return n === 0 ? t("No players yet") : `👥 ${n === 1 ? t("1 player") : t("{n} players", { n })}`;
                  })()}
                </span>
              </Link>
            );
          })}
        </div>
      )}
      {/* Prize and players update by themselves while the round is open */}
      {round && bettable && <LiveRefresh seconds={30} />}
      <QuickActions
        username={me.username}
        balanceUnits={me.balance_units}
        roundOpen={!!round && bettable}
        picksNeeded={picksNeededWithin(todo, 24)}
      />
      <ChannelBanner lang={lang} className="mb-4" />
      {/* Superbru-style "picks needed" countdown chips */}
      <div className="mb-4 grid grid-cols-3 gap-2 sm:gap-3">
        {[24, 48, 72].map((h) => {
          const n = picksNeededWithin(todo, h);
          return (
            <Link
              key={h}
              href="/todo"
              className={`rounded-2xl border px-3 py-3 transition hover:border-lilac/50 ${
                n > 0 ? "border-rose-300/30 bg-rose-400/10" : "border-white/5 bg-card/50"
              }`}
            >
              <p className="flex items-center gap-1.5 text-xs font-bold text-mist">
                <ClockIcon size={13} /> {t("{n} hours", { n: h })}
              </p>
              <p className={`mt-0.5 text-sm font-extrabold ${n > 0 ? "text-rose-100" : "text-emerald-200"}`}>
                {n > 0 ? t("{n} slips to place", { n }) : t("All set")}
              </p>
            </Link>
          );
        })}
      </div>

      {/* Tabs */}
      <div className="mb-5 inline-flex rounded-full border border-white/10 bg-ink/60 p-1">
        {[
          { key: "upcoming", label: t("Upcoming") },
          { key: "results", label: t("Live & Results") },
        ].map((item) => (
          <Link
            key={item.key}
            href={item.key === "upcoming" ? "/dashboard" : "/dashboard?tab=results"}
            className={`rounded-full px-5 py-2 text-xs font-bold uppercase tracking-wider transition ${
              tab === item.key ? "bg-lilac text-ink" : "text-mist hover:text-white"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {tab === "results" ? (
        recent.length === 0 ? (
          <div className="rounded-[2rem] border border-white/5 bg-card/60 p-10 text-center">
            <p className="text-lg font-bold">{t("No results yet")}</p>
            <p className="mt-1 text-sm text-mist">{t("Matches from your rounds appear here once they kick off.")}</p>
          </div>
        ) : (
          <div className="space-y-5">
            {groupByDay(recent, lang).map((g) => (
              <section key={g.key}>
                <h2 className="mb-2 px-1 text-xs font-bold uppercase tracking-[0.15em] text-lilac">{g.label}</h2>
                <div className="space-y-2">
                  {g.matches.map((m) => {
                    const p = myPick.get(m.id);
                    return (
                      <MatchLine
                        key={m.id}
                        m={m}
                        right={
                          p ? (
                            <>
                              <span className="font-bold text-white">
                                {p.h}–{p.a}
                                {p.def && <span className="ml-1 text-[10px] text-amber-200" title="Default pick">D</span>}
                              </span>
                              <PointsChip points={p.pts} />
                            </>
                          ) : (
                            <span className="text-mist/60">{t("no pick")}</span>
                          )
                        }
                      />
                    );
                  })}
                </div>
              </section>
            ))}
            <p className="text-center text-xs text-mist">{t("Tap a match to see everyone's picks.")}</p>
          </div>
        )
      ) : round ? (
        <>
          {/* Round hero */}
          <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-white/5 bg-gradient-to-br from-[#1f4a14] via-card to-ink p-6">
            <div className="animate-glow pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lilac/25 blur-3xl" />
            <div className="relative flex flex-wrap items-start justify-between gap-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">
                  {t(round.status === "open" ? "Current round" : round.status === "locked" ? "In progress" : "Last round")}
                </p>
                <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{splitRoundName(round.name).main}</h1>
                {splitRoundName(round.name).sub && <p className="text-sm font-semibold text-lilac-soft">{splitRoundName(round.name).sub}</p>}
                <p className="mt-1 text-sm text-mist">
                  {t("{n} matches · entry {fee}", { n: matches.length, fee: free ? t("Free") : formatUnits(Number(round.entry_fee_units)) })}
                  {marketInfo(round.auto_slot)
                    ? ` · ${marketInfo(round.auto_slot)!.emoji} ${marketInfo(round.auto_slot)!.note}`
                    : slotInfo(round.auto_slot)
                      ? ` · ${slotInfo(round.auto_slot)!.emoji} ${t("all kickoffs {hours}", { hours: slotHours(round.auto_slot as Slot) })}`
                      : ""}
                </p>
                {lockAt && (
                  <p className="mt-1 text-sm font-semibold text-white">
                    🔒 {t(round.status === "open" && bettable ? "Locks at {time} EAT" : "Locked at {time} EAT", { time: formatKickoff(lockAt) })}
                    <span className="font-normal text-mist"> {t("(first kickoff)")}</span>
                  </p>
                )}
              </div>
              {pool && (
                <div className="text-right">
                  {mine?.kind !== "waiting" && (
                    <>
                      <p className="flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">
                        <TrophyIcon size={13} /> {t(mine ? "You can win" : "Prize pot")}
                      </p>
                      <p className="text-3xl font-extrabold text-white">{formatEtb(unitsToEtb(mine ? (myWinUnits(mine) ?? 0) : pool.prize_fund_units))}</p>
                    </>
                  )}
                  {free ? (
                    <p className="ml-auto max-w-xs text-[11px] text-mist">{t("Free round: the prize is paid when at least {min} players join ({n} so far).", { min: freeMinPlayers(round), n: pool.players })}</p>
                  ) : mine ? (
                    <p className={`ml-auto max-w-xs text-sm font-semibold ${mine.kind === "waiting" ? "text-mist" : "text-white"}`}>{mine.kind === "waiting" ? t(WAITING_MESSAGE) : t("+ your {amount} stake comes back if you win", { amount: etbLabel(mine.ownUnits) })}</p>
                  ) : (
                    <p className="text-[11px] text-mist">
                      {t("winner gets their stake back + {pct}% of the other {amount} in bets", { pct: Math.round((1 - Number(round.house_cut)) * 100), amount: formatEtb(unitsToEtb(Math.max(0, pool.entrants - 1) * Number(round.entry_fee_units))) })}
                    </p>
                  )}
                  {!free && (
                    <p className="ml-auto mt-1 max-w-xs text-[11px] text-mist">{t("From {n} players the prize is split: 1st 60%, 2nd 25%, 3rd 15%.", { n: PODIUM_MIN_PLAYERS.toLocaleString("en-US") })}</p>
                  )}
                  {breakdown && (
                    <dl className="ml-auto mt-2 w-full max-w-xs rounded-2xl bg-ink/50 p-3 text-left text-xs tabular-nums">
                      <dt className="mb-1.5 font-bold text-lilac">{t("If one of your slips wins")}</dt>
                      {[
                        [t("Your stake back"), breakdown.stakeBack],
                        [t("From other players"), breakdown.fromOthers],
                        ...(breakdown.fromMine > 0 ? [[t("From your other slips"), breakdown.fromMine] as [string, number]] : []),
                      ].map(([label, units]) => (
                        <div key={label as string} className="flex justify-between gap-3 text-mist">
                          <span>{label}</span>
                          <span className="text-white">{formatEtb(unitsToEtb(units as number))}</span>
                        </div>
                      ))}
                      <div className="mt-1.5 flex justify-between gap-3 border-t border-white/10 pt-1.5 font-bold text-white">
                        <span>{t("You get")}</span>
                        <span>{formatEtb(unitsToEtb(breakdown.total))}</span>
                      </div>
                      <div className="flex justify-between gap-3 text-mist">
                        <span>{t("You paid (slips: {n})", { n: slips.length })}</span>
                        <span>{formatEtb(unitsToEtb(breakdown.paid))}</span>
                      </div>
                      <div className={`flex justify-between gap-3 font-bold ${breakdown.profit > 0 ? "text-emerald-200" : "text-rose-200"}`}>
                        <span>{t("Profit")}</span>
                        <span>{breakdown.profit > 0 ? "+" : ""}{formatEtb(unitsToEtb(breakdown.profit))}</span>
                      </div>
                      {breakdown.fromMine > 0 && (
                        <dd className="mt-1.5 text-[11px] leading-snug text-mist">
                          {t("Each slip is its own bet, so our {pct}% fee is also taken from your other slips.", { pct: Math.round(Number(round.house_cut) * 100) })}
                        </dd>
                      )}
                    </dl>
                  )}
                  <p className="flex items-center justify-end gap-1 text-xs text-mist">
                    <UsersIcon size={13} /> {pool.entrants === 1 ? t("1 slip") : t("{n} slips", { n: pool.entrants })} ·{" "}
                    {mine && lang === "en" ? playersLabel(pool.players, true) : pool.players === 1 ? t("1 player") : t("{n} players", { n: pool.players })}
                  </p>
                </div>
              )}
            </div>
            <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
              {bettable && lockAt ? (
                <Countdown to={lockAt} label={t("Betting closes in")} />
              ) : (
                <span className="text-xs font-bold uppercase tracking-widest text-rose-200">{t("Betting closed")}</span>
              )}
              {slips.length > 0 && (
                <span className="rounded-full bg-lilac/15 px-3 py-1 text-xs font-bold text-lilac-soft">
                  {slips.length === 1 ? t("1 slip placed") : t("{n} slips placed", { n: slips.length })}
                </span>
              )}
              <Link href="/leaderboard" className="text-xs font-bold uppercase tracking-wider text-lilac hover:text-lilac-soft">
                {t("Leaderboard")} →
              </Link>
            </div>
          </section>

          {leagueNames.length > 0 && (
            <p className="mb-4 rounded-2xl border border-lilac/20 bg-lilac/10 p-3 text-sm text-mist">
              🏳️ {t("Your Slip #1 also counts in your leagues: {names}", { names: leagueNames.join(", ") })}
              {slips.length === 0 && ` ${t("Place a slip to play.")}`}
            </p>
          )}

          <div id="slip" className="scroll-mt-20">
          <PredictionBoard
            roundId={round.id}
            bettable={bettable}
            entryFeeLabel={free ? t("Free") : formatUnits(Number(round.entry_fee_units))}
            free={free}
            inviteUrl={me.referral_code ? inviteLink(SITE_URL, me.referral_code) : SITE_URL}
            balanceUnits={me.balance_units}
            entryFeeUnits={free ? 0 : Number(round.entry_fee_units)}
            matches={matches}
            slips={slips}
            form={form}
            crowd={crowd}
            chances={premium ? chances : undefined}
            startNew={newSlip === "1"}
          />
          </div>
          {/* Premium before the lock; free for everyone once the round has locked. */}
          <CrowdPicks roundId={round.id} matches={matches} premium={premium} locked={!bettable} />
        </>
      ) : (
        <>
        <div className="rounded-[2rem] border border-white/5 bg-card/60 p-6 text-center sm:p-10">
          <p className="text-lg font-bold">{t("Waiting for the next round")}</p>
          <p className="mt-1 text-sm text-mist">
            {t("Rounds open by themselves for the weekend, the Champions League and busy midweeks, when at least 8 matches are played within two days.")}
          </p>
          {upcoming.length === 0 && (
            <p className="mx-auto mt-4 max-w-xl rounded-2xl border border-amber-200/20 bg-amber-200/5 px-4 py-3 text-sm text-amber-50">
              ⚽ {t("No league matches in the next few days, usually an international break. Rounds open by themselves as soon as the leagues are back.")}
            </p>
          )}
          {upcoming.length > 0 && (
            <div className="mx-auto mt-5 max-w-xl text-left">
              <div className="mb-3 flex justify-center">
                <Countdown to={upcoming[0].kickoff_at} label={t("Next kickoff in")} />
              </div>
              <div className="space-y-2">
                {upcoming.map((m) => (
                  <MatchLine key={m.id} m={m} sub={<span className="text-[11px] text-mist">{formatKickoff(m.kickoff_at)} EAT</span>} />
                ))}
              </div>
            </div>
          )}
          <p className="mt-1 text-sm text-mist">
            {lastSettled ? (
              <>
                {t("{name} is finished.", { name: lastSettled.name })}{" "}
                <Link href="/results" className="font-bold text-lilac hover:text-lilac-soft">{t("See the results")} →</Link>{" "}
              </>
            ) : null}
            {t("Top up your wallet so you're ready.")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/wallet" className="rounded-full bg-lilac px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink hover:bg-lilac-soft">
              {t("Top up wallet")}
            </Link>
            {me.is_admin && (
              <Link href="/admin" className="rounded-full border border-white/60 px-5 py-2.5 text-xs font-bold uppercase tracking-wider hover:bg-white/10">
                {t("Create a round now")} →
              </Link>
            )}
          </div>
        </div>
        </>
      )}
      {tab !== "results" && <RecentWinners />}
    </AppShell>
  );
}
