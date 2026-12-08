import { HowToPlay } from "@/components/HowToPlay";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getMe } from "@/lib/me";
import { myPrize, myWinUnits, SOLO_REFUND_MESSAGE, WAITING_MESSAGE } from "@/lib/solo";
import { getT, getFormats } from "@/lib/i18n-server";
import { AppShell } from "@/components/AppShell";
import { Banner } from "@/components/ui";
import { TrophyIcon, UsersIcon } from "@/components/icons";
import { CopyInvite, JoinLeagueBox } from "../LeagueForms";
import { SITE_URL } from "@/lib/site";
import { LiveRefresh } from "@/components/LiveRefresh";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `League ${decodeURIComponent(code).toUpperCase()} · GebetaSoccer` };
}

interface League {
  id: number;
  code: string;
  name: string;
  captain_id: string;
  round_id: number;
  entry_fee_units: number;
  house_cut: number;
  status: string;
  rounds: { name: string; status: string } | null;
}
interface Member {
  username: string;
  status: string;
  is_captain: boolean;
  is_me: boolean;
}
interface Row {
  rank: number;
  username: string;
  points: number;
  slam_points: number;
  correct_results: number;
  exact_scores: number;
  close_picks: number;
  predicted: number;
  is_me: boolean;
}

export default async function LeaguePage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const { etbLabel, unitsLabel } = await getFormats();
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).toUpperCase();
  const { created } = await searchParams;
  const me = await getMe(`/leagues/${code}`);
  const supabase = await createClient();
  const t = await getT();

  // Only members can list leagues; anyone signed in can open one by its exact code.
  const { data } = await supabase.rpc("get_league_by_code", { p_code: code }).maybeSingle();
  const row = data as (Omit<League, "rounds"> & { round_name: string; round_status: string }) | null;
  const league: League | null = row ? { ...row, rounds: { name: row.round_name, status: row.round_status } } : null;
  if (!league) {
    return (
      <AppShell title="League not found" next="/leagues">
        <p className="text-sm text-mist">
          {t("No league has the code {code}. Check the code with your friend.", { code })}{" "}
          <Link href="/leagues" className="font-bold text-lilac">{t("Create your own league")} →</Link>
        </p>
      </AppShell>
    );
  }

  const [{ data: myRow }, { data: poolData }, { data: membersData }, { data: tableData }] = await Promise.all([
    supabase.from("league_members").select("status").eq("league_id", league.id).eq("user_id", me.id).maybeSingle(),
    supabase.rpc("get_league_pool", { p_league_id: league.id }).maybeSingle(),
    supabase.rpc("get_league_members", { p_league_id: league.id }),
    supabase.rpc("get_league_leaderboard", { p_league_id: league.id }),
  ]);
  const myStatus = ((myRow as { status: string } | null)?.status ?? "none") as "none" | "pending" | "active" | "rejected";
  const pool = (poolData ?? { members: 0, pending: 0, pool_units: 0, prize_fund_units: 0 }) as {
    members: number;
    pending: number;
    pool_units: number;
    prize_fund_units: number;
  };
  const members = (membersData ?? []) as Member[];
  const table = ((tableData ?? []) as Row[]).map((r) => ({ ...r, points: Number(r.points), slam_points: Number(r.slam_points) }));
  const fee = Number(league.entry_fee_units);
  const isCaptain = league.captain_id === me.id;
  const canSeeInside = myStatus === "active" || isCaptain;
  const open = league.status === "open" && league.rounds?.status === "open";
  const site = SITE_URL;
  const inviteUrl = `${site}/join/${league.code}`;
  // Joining is not playing: a member also needs a slip on the league's round.
  const { count: mySlips } = myStatus === "active"
    ? await supabase.from("slips").select("id", { count: "exact", head: true }).eq("round_id", league.round_id).eq("user_id", me.id)
    : { count: 0 };
  const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
  const memberCount = Number(pool.members);
  const imIn = myStatus === "active";
  // A member never sees their own entry fee as a prize from others.
  const mine = fee > 0 && imIn && league.status === "open" ? myPrize(Number(pool.prize_fund_units), fee, memberCount - 1) : null;
  const soloRefunded = fee > 0 && league.status === "settled" && memberCount === 1;

  return (
    <AppShell next={`/leagues/${code}`}>
      <Link href="/leagues" className="mb-4 inline-block text-xs font-bold uppercase tracking-wider text-lilac hover:text-lilac-soft">
        ← {t("My leagues")}
      </Link>
      {open && <LiveRefresh seconds={30} />}
      {created && <div className="mb-4"><Banner kind="success">{t("League created! Share the invite link below with your friends.")}</Banner></div>}

      {/* Header */}
      <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-white/5 bg-gradient-to-br from-[#1f4a14] via-card to-ink p-6">
        <div className="animate-glow pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lilac/25 blur-3xl" />
        <div className="relative flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">
              {t("Private league")} · {t(fee > 0 ? "Paid" : "Free")} · {league.status === "settled" ? t("Finished") : league.rounds?.name}
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{league.name}</h1>
            <p className="mt-1 text-sm text-mist">
              {t("Code")} <b className="text-white">{league.code}</b> · {fee > 0 ? t("Entry {units} ({amount})", { units: unitsLabel(fee), amount: etbLabel(fee) }) : t("Free to join")}
            </p>
          </div>
          <div className="text-right">
            {fee > 0 && !soloRefunded && mine?.kind !== "waiting" && (
              <>
                <p className="flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">
                  <TrophyIcon size={13} /> {t(mine ? "You can win" : "Winner gets")}
                </p>
                <p className="text-3xl font-extrabold">{etbLabel(mine ? (myWinUnits(mine) ?? 0) : Number(pool.prize_fund_units))}</p>
              </>
            )}
            {mine && (
              <p className={`ml-auto max-w-xs text-sm font-semibold ${mine.kind === "waiting" ? "text-mist" : "text-white"}`}>{mine.kind === "waiting" ? t(WAITING_MESSAGE) : t("+ your {amount} stake comes back if you win", { amount: etbLabel(mine.ownUnits) })}</p>
            )}
            {soloRefunded && imIn && <p className="ml-auto max-w-xs text-sm font-semibold text-white">{t(SOLO_REFUND_MESSAGE)}</p>}
            <p className="flex items-center justify-end gap-1 text-xs text-mist">
              <UsersIcon size={13} /> {imIn ? t("{n} + you", { n: Math.max(0, memberCount - 1) }) : memberCount === 1 ? t("1 player") : t("{n} players", { n: memberCount })}
              {Number(pool.pending) > 0 && ` · ${t("{n} waiting", { n: Number(pool.pending) })}`}
            </p>
          </div>
        </div>
      </section>

      {open && myStatus === "active" && (
        (mySlips ?? 0) === 0 ? (
          <section className="mb-5 rounded-2xl bg-gold p-5 text-ink">
            <p className="text-xs font-black uppercase tracking-widest">{t("Your next step")}</p>
            <p className="mt-1 text-lg font-black">{t("You are in the league, but you are not playing yet. Place your slip.")}</p>
            <p className="mt-1 text-sm font-semibold">{t("Type your score for every match of the round before the first kickoff. The slip costs the round's normal entry (1 Unit), separate from the league fee.")}</p>
            <Link href={`/dashboard?round=${league.round_id}`} className="mt-3 inline-block rounded-full bg-ink px-6 py-3 text-xs font-black uppercase tracking-wider text-white">{t("Place my slip")} →</Link>
          </section>
        ) : (
          <div className="mb-5 rounded-2xl border border-lilac/40 bg-lilac/10 px-4 py-3 text-sm text-white">
            ✅ <b>{t("You are playing.")}</b> {t(memberCount < 2 ? "Now invite friends. They must join and place their own slip." : "Wait for the matches: points appear in the table below.")}
          </div>
        )
      )}
      <HowToPlay game="league" open={myStatus !== "active"} />

      <div className="grid gap-5 lg:grid-cols-[1fr_minmax(0,22rem)]">
        <div className="space-y-5">
          {/* Join */}
          {myStatus !== "active" && (
            <section className={card}>
              <h2 className="mb-3 text-lg font-extrabold">{t(open ? "Join this league" : "This league is closed")}</h2>
              {open ? (
                <JoinLeagueBox code={league.code} fee={fee} balance={me.balance_units} status={myStatus === "none" ? "none" : myStatus} />
              ) : (
                <p className="text-sm text-mist">{t("Its round has already started or finished.")}</p>
              )}
            </section>
          )}

          {/* Table */}
          {canSeeInside && (
            <section className={card}>
              <div className="mb-4 flex items-baseline justify-between gap-3">
                <h2 className="text-lg font-extrabold">{t("League table")}</h2>
                {myStatus === "active" && open && (
                  <Link href="/dashboard" className="text-xs font-bold uppercase tracking-wider text-lilac hover:text-lilac-soft">
                    {t("My slips")} →
                  </Link>
                )}
              </div>
              {table.length === 0 ? (
                <p className="py-6 text-center text-sm text-mist">{t("The table fills up once players join and matches are played.")}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-white/10 text-left text-[10px] font-bold uppercase tracking-[0.15em] text-mist/70">
                        <th className="py-3 pr-3">#</th>
                        <th className="py-3 pr-3">{t("Player")}</th>
                        <th className="py-3 pr-3 text-right">{t("Exact")}</th>
                        <th className="py-3 pr-3 text-right">{t("Correct")}</th>
                        <th className="py-3 text-right">{t("Points")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {table.map((r) => (
                        <tr key={r.username} className={r.is_me ? "bg-lilac/10" : ""}>
                          <td className="py-3 pr-3 font-extrabold">{r.rank === 1 ? "🏆" : r.rank}</td>
                          <td className="py-3 pr-3 font-bold">
                            {r.username}
                            {r.is_me && <span className="ml-1 text-xs text-lilac">({t("you")})</span>}
                          </td>
                          <td className="py-3 pr-3 text-right">{r.exact_scores}</td>
                          <td className="py-3 pr-3 text-right">{r.correct_results}</td>
                          <td className="py-3 text-right font-extrabold text-lilac-soft">
                            {r.points}
                            {r.slam_points > 0 && <span className="ml-1 text-[10px] text-amber-200">+{r.slam_points}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-3 text-xs text-mist">
                {t("Each member's Slip #1 in {round} is their league entry, so place a slip on the Predict page to play. Same scoring as the main game: exact 3 · close 1.5 · result 1, plus Slam Points.", { round: league.rounds?.name ?? t("the round") })}
                {fee > 0 && ` ${t("The winner gets their fee back + 70% of the other fees (ties share it) when the round is settled.")}`}
              </p>
            </section>
          )}
        </div>

        <div className="space-y-5">
          {/* Invite */}
          {canSeeInside && open && (
            <section className={card}>
              <h2 className="mb-1 text-lg font-extrabold">{t("Invite friends")}</h2>
              <p className="mb-3 text-xs text-mist">{t(fee > 0 ? "Anyone with this link or code can join after paying the entry fee." : "Anyone with this link or code can join.")}</p>
              <CopyInvite url={inviteUrl} code={league.code} name={league.name} />
            </section>
          )}

          {/* Members */}
          {canSeeInside && (
            <section className={card}>
              <h2 className="mb-3 text-lg font-extrabold">{t("Players")}</h2>
              <ul className="space-y-2">
                {members.map((m) => (
                  <li key={m.username} className="flex items-center gap-3 text-sm">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lilac/15 text-xs font-extrabold text-lilac">
                      {m.username.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="flex-1 truncate font-semibold">
                      {m.username}
                      {m.is_me && <span className="ml-1 text-xs text-lilac">({t("you")})</span>}
                    </span>
                    {m.is_captain && <span className="text-[10px] font-bold uppercase text-lilac">{t("Captain")}</span>}
                    {m.status === "pending" && (
                      <span className="rounded-full bg-amber-200/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-100">{t("Awaiting payment")}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
