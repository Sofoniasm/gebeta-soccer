import { HowToPlay } from "@/components/HowToPlay";
import Link from "next/link";
import { getMe } from "@/lib/me";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { Banner } from "@/components/ui";
import { Crest, dayOf, timeOf } from "@/components/MatchLine";
import { TrophyIcon, UsersIcon } from "@/components/icons";
import { Avatar } from "@/components/Avatar";
import { SITE_URL } from "@/lib/site";
import { TELEGRAM_BOT_USERNAME } from "@/lib/telegram";
import { cancelRight, challengePrizeUnits, type Challenge } from "@/lib/challenges";
import { myPrize, myWinUnits, SOLO_REFUND_MESSAGE, WAITING_MESSAGE } from "@/lib/solo";
import { etbLabel as etbIn } from "@/lib/money";
import { getT, getFormats, getLang } from "@/lib/i18n-server";
import { normalizeProps, PROP_INFO, propSummary } from "@/lib/challenge-props";
import { getForm } from "@/lib/form";
import { LiveRefresh } from "@/components/LiveRefresh";
import { getMatchesCrowd } from "@/lib/crowd";
import { getMyPremium } from "@/lib/premium";
import { CancelChallengeButton, ChallengePicksForm, ShareChallenge } from "./ChallengePlay";
import { InvitePlayers, type InvitedRow } from "./InvitePlayers";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return { title: `Challenge ${decodeURIComponent(code).toUpperCase()} · GebetaSoccer` };
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export default async function ChallengePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ created?: string }> }) {
  const lang = await getLang();
  const { etbLabel, unitsLabel, formatKickoff } = await getFormats();
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).toUpperCase();
  const { created } = await searchParams;
  const me = await getMe(`/challenges/${code}`);
  const supabase = await createClient();
  const t = await getT();
  const { data } = await supabase.rpc("get_challenge", { p_code: code });

  if (!data) {
    return (
      <AppShell title="Challenge" next={`/challenges/${code}`}>
        <Banner kind="error">{t("Challenge {code} was not found. Check the link or ask your friend for the code.", { code })}</Banner>
        <Link href="/challenges" className="mt-4 inline-block text-sm font-bold text-lilac">← {t("My challenges")}</Link>
      </AppShell>
    );
  }

  const raw0 = data as Challenge;
  const c: Challenge = {
    ...raw0,
    stake_units: Number(raw0.stake_units),
    prize_units: num(raw0.prize_units),
    players: Number(raw0.players),
    props: normalizeProps(raw0.props),
    entries: raw0.entries.map((e) => ({ ...e, points: num(e.points), payout_units: num(e.payout_units), picks: e.picks?.map((p) => ({ ...p, points: num(p.points), prop_points: num(p.prop_points) })) ?? null })),
  };

  const open = c.status === "open" && !c.locked;
  const full = c.max_players !== null && c.players >= c.max_players;
  const prize = c.status === "settled" && c.prize_units !== null ? c.prize_units : challengePrizeUnits(c.stake_units, c.players);
  // A player in the challenge never sees their own stake as a prize from others.
  const mine = c.is_member && c.status === "open" ? myPrize(prize, c.stake_units, c.players - 1) : null;
  const cancel = cancelRight(c);
  const url = `${SITE_URL}/challenges/${c.code}`;
  const tgLink = TELEGRAM_BOT_USERNAME ? `https://t.me/${TELEGRAM_BOT_USERNAME}?start=c_${c.code}` : null;
  const winners = c.entries.filter((e) => e.rank === 1 && (e.payout_units ?? 0) > 0);
  // Last 5 results and crowd picks for the join / edit form (while the challenge is open).
  const [form, crowd] = c.status === "open" && !c.locked
    ? await Promise.all([
        getForm(supabase, c.matches.flatMap((m) => [m.home_team, m.away_team])),
        // Other players' picks are a Premium feature.
        getMyPremium(supabase, me.id).then((p) => (p.active ? getMatchesCrowd(supabase, c.matches.map((m) => m.id)) : {})),
      ])
    : [{}, {}];
  // Creator: who was invited. Anyone else: were they invited (banner on top)?
  const [{ data: invitedRows }, { data: myInvites }] = await Promise.all([
    c.is_creator && open ? supabase.rpc("challenge_invite_list", { p_code: c.code }) : Promise.resolve({ data: [] }),
    !c.is_member && open ? supabase.rpc("my_challenge_invites") : Promise.resolve({ data: [] }),
  ]);
  const invited = ((invitedRows ?? []) as InvitedRow[]).map((r) => ({ phone: r.phone, status: r.status }));
  const invitedByName = !c.is_member ? ((myInvites ?? []) as { code: string; creator: string }[]).find((i) => i.code === c.code)?.creator ?? null : null;
  const { data: avatarRows } = await supabase.rpc("get_avatars", { p_usernames: c.entries.map((e) => e.username) });
  const avatarOf = new Map(((avatarRows ?? []) as { username: string; avatar_url: string }[]).map((a) => [a.username, a.avatar_url]));
  const card = "rounded-[2rem] border border-white/5 bg-card/60 p-5 sm:p-6";
  const pill =
    c.status === "settled" ? ["Finished", "bg-white/10 text-mist"] :
    c.status === "refunded" ? ["Refunded", "bg-white/10 text-mist"] :
    c.status === "cancelled" ? ["Cancelled", "bg-white/10 text-mist"] :
    c.locked ? ["Live", "bg-rose-400/15 text-rose-200"] : ["Open", "bg-lilac/20 text-lilac-soft"];

  return (
    <AppShell title="Challenge" next={`/challenges/${c.code}`}>
      <Link href="/challenges" className="mb-4 inline-block text-xs font-bold uppercase tracking-widest text-lilac hover:text-lilac-soft">← {t("My challenges")}</Link>
      {c.status === "open" && <LiveRefresh seconds={30} />}
      {created && <div className="mb-4"><Banner kind="success">{t("Challenge created and your stake is locked. Now send the link to your friends!")}</Banner></div>}
      {invitedByName && <div className="mb-4"><Banner kind="success">🤝 {t("{name} challenged you! Enter your score for every match below and press Join to take the challenge.", { name: invitedByName })}</Banner></div>}

      {/* Header */}
      <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-lilac/20 bg-gradient-to-br from-[#2f7d17] via-card to-ink p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${pill[1]}`}>{t(pill[0])}</span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-mist">{c.code} · {t("by {name}", { name: c.creator })}</span>
        </div>
        <h1 className="mt-2 text-2xl font-extrabold leading-tight sm:text-3xl">{c.title}</h1>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-ink/50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-mist">{t("Stake")}</p>
            <p className="mt-1 text-sm font-extrabold sm:text-lg">{etbLabel(c.stake_units)}</p>
          </div>
          <div className="rounded-2xl bg-ink/50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-mist">{t("Players")}</p>
            <p className="mt-1 text-sm font-extrabold sm:text-lg">
              {c.is_member ? t("{n} + you", { n: Math.max(0, c.players - 1) }) : c.players}
              {c.max_players ? <span className="text-xs font-bold text-mist">{` / ${c.max_players}`}</span> : null}
            </p>
          </div>
          <div className="rounded-2xl bg-ink/50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-mist">{t(c.status === "settled" ? "Paid" : mine ? "You win" : "Prize")}</p>
            <p className="mt-1 text-sm font-extrabold text-lilac-soft sm:text-lg">{mine?.kind === "waiting" ? "—" : etbLabel(mine ? (myWinUnits(mine) ?? 0) : prize)}</p>
          </div>
        </div>
        {mine && <p className={`mt-3 text-sm font-semibold ${mine.kind === "waiting" ? "text-mist" : "text-white"}`}>{mine.kind === "waiting" ? t(WAITING_MESSAGE) : t("+ your {amount} stake comes back if you win", { amount: etbLabel(mine.ownUnits) })}</p>}
        <p className="mt-3 text-xs text-mist">
          {open
            ? t("Closes at the first kickoff: {time}. Winner gets their stake back + {pct}% of the other stakes; ties share.", { time: formatKickoff(c.lock_at), pct: Math.round((1 - Number(c.fee_pct)) * 100) })
            : c.status === "open"
              ? t("Matches under way. Scores update as results come in; the prize is paid automatically when the last match ends.")
              : t("Started {time}.", { time: formatKickoff(c.lock_at) })}
        </p>
        {c.props.length > 0 && (
          <p className="mt-2 text-xs text-mist">
            ⭐ {t("Extra picks:")} <b className="text-white">{c.props.map((k) => t(PROP_INFO[k].label)).join(" · ")}</b> ({t("+1 point each per match")})
          </p>
        )}
      </section>

      {/* Outcome banners */}
      {c.status === "settled" && (
        <div className="mb-5">
          <Banner kind="success">
            {winners.length === 0
              ? t("Challenge finished.")
              : `🏆 ${t(winners.length > 1 ? "{names} won {amount} each." : "{names} won {amount}.", { names: winners.map((w) => (w.is_me ? t("You") : w.username)).join(" & "), amount: etbLabel(winners[0].payout_units ?? 0) })}`}
          </Banner>
        </div>
      )}
      {c.status === "refunded" && (
        <div className="mb-5">
          <Banner kind="success">
            {c.players <= 1
              ? t(c.is_member ? SOLO_REFUND_MESSAGE : "Nobody else joined, so the stake was refunded in full.")
              : t("Every match was called off, or everyone finished level, so every stake went back to the wallets in full.")}
          </Banner>
        </div>
      )}
      {c.status === "cancelled" && <div className="mb-5"><Banner kind="success">{t("This challenge was cancelled and every stake went back to the wallets.")}</Banner></div>}

      {/* Share (members, while open) */}
      {open && c.is_member && (
        <section className={`${card} mb-5`}>
          <h2 className="mb-1 text-lg font-extrabold">{t("Invite friends")}</h2>
          <p className="mb-3 text-sm text-mist">{t("They need {amount} ({units}) in their wallet to join.", { amount: etbLabel(c.stake_units), units: unitsLabel(c.stake_units) })} {t("Code")} <b className="text-white">{c.code}</b></p>
          <ShareChallenge url={url} code={c.code} title={c.title} stakeEtb={etbIn(c.stake_units, "am")} tgLink={tgLink} />
          {cancel.can && (
            <div className="mt-4 space-y-2 border-t border-white/5 pt-4">
              <CancelChallengeButton code={c.code} everyone={cancel.until !== null} />
              {cancel.until && <p className="text-xs text-mist">{t("Any player can cancel until {time}. After that it is final.", { time: formatKickoff(cancel.until) })}</p>}
            </div>
          )}
        </section>
      )}

      {/* Invite players by phone number (creator, while open) */}
      {open && c.is_creator && (
        <section className={`${card} mb-5`}>
          <h2 className="mb-1 text-lg font-extrabold">{t("Invite players by phone number")}</h2>
          <p className="mb-3 text-sm text-mist">{t("They get a clear notification with your challenge: stake, matches and closing time.")}</p>
          <InvitePlayers code={c.code} invited={invited} />
        </section>
      )}

      {/* Join / edit */}
      {open && !c.is_member && (
        <section className={`${card} mb-5`}>
          {full ? (
            <p className="text-sm text-mist">{t("This challenge is full.")}</p>
          ) : (
            <>
              <h2 className="text-lg font-extrabold">{t("Join this challenge")}</h2>
              <p className="mb-4 mt-1 text-sm text-mist">
                {t("Enter your score for every match. {amount} is taken from your wallet when you join. Your balance:", { amount: etbLabel(c.stake_units) })} <b className="text-white">{etbLabel(me.balance_units)}</b>
              </p>
              <p className="-mt-2 mb-4 text-xs text-mist">{t("Any player can cancel for 15 minutes after the first friend joins. After that it is final.")}</p>
              <p className="-mt-2 mb-4 text-xs font-bold text-lilac-soft">{t("See what the other players picked in the Matches list below before you decide. Your scores are final once you join.")}</p>
              {me.phone_verified_at ? (
                <ChallengePicksForm code={c.code} matches={c.matches} myPicks={null} mode="join" stakeUnits={c.stake_units} balanceUnits={me.balance_units} props={c.props} form={form} crowd={crowd} />
              ) : (
                <Banner kind="error">{t("Confirm your phone number first.")} <Link href="/profile" className="underline">{t("Go to Profile")}</Link></Banner>
              )}
            </>
          )}
        </section>
      )}
      {open && c.is_member && (
        <section className={`${card} mb-5`}>
          <h2 className="text-lg font-extrabold">{t("Your scores are in")}</h2>
          <p className="mt-1 text-sm text-mist">{t("Scores are final once you are in, and every player can see everyone's scores below, free, at any time.")}</p>
        </section>
      )}

      {/* Players / standings */}
      <section className={`${card} mb-5`}>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-extrabold">{c.locked ? <TrophyIcon size={18} /> : <UsersIcon size={18} />} {t(c.locked ? "Standings" : "Who's in")}</h2>
        {c.locked && <p className="mb-2 text-xs text-mist">{t("Tap a player to see every score they picked and how it is going.")}</p>}
        <ul className="divide-y divide-white/5">
          {c.entries.map((e, i) => (
            <li key={e.username} className={e.is_me ? "font-bold text-white" : ""}>
              <details className="group">
                <summary className="flex cursor-pointer list-none items-center gap-3 py-2.5 [&::-webkit-details-marker]:hidden">
                  <span className="w-6 text-center text-sm font-extrabold text-mist">{c.locked ? e.rank ?? i + 1 : i + 1}</span>
                  <Avatar name={e.username} src={avatarOf.get(e.username)} size={30} />
                  <span className="min-w-0 flex-1 truncate text-sm">{e.username}{e.is_me && ` (${t("you")})`}</span>
                  {c.locked && <span className="text-sm font-extrabold">{t("{n} pts", { n: e.points ?? 0 })}</span>}
                  {(e.payout_units ?? 0) > 0 && <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-xs font-bold text-emerald-200">+{etbLabel(e.payout_units ?? 0)}</span>}
                  <span className="text-xs text-mist transition group-open:rotate-90">▶</span>
                </summary>
                <ul className="mb-3 ml-9 space-y-1.5 rounded-2xl bg-ink/40 p-3 text-sm font-normal">
                  {c.matches.map((m) => {
                    const p = e.picks?.find((x) => x.match_id === m.id);
                    if (!p) return null;
                    const pts = p.points;
                    const hasScore = m.home_score !== null && m.away_score !== null && (m.status === "finished" || m.status === "live");
                    const mark = pts === null ? "⏳" : pts >= 3 ? "✅" : pts >= 1.5 ? "🟡" : pts > 0 ? "🔵" : "❌";
                    return (
                      <li key={m.id} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-xs text-mist">{m.home_team} - {m.away_team}</span>
                        <b className="text-white">{p.home}-{p.away}</b>
                        {hasScore && <span className="text-xs text-mist">({m.home_score}-{m.away_score}{m.status === "live" ? ` ${t("LIVE")}` : ""})</span>}
                        <span className="w-12 text-right text-xs font-bold">{mark} {pts ?? ""}</span>
                      </li>
                    );
                  })}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      </section>

      {/* Matches with everyone's picks (open to every player from the start) */}
      <section className={card}>
        <h2 className="mb-3 text-lg font-extrabold">{t("Matches")}</h2>
        <div className="space-y-3">
          {c.matches.map((m) => {
            const done = (m.status === "finished" || m.status === "live") && m.home_score !== null && m.away_score !== null;
            return (
              <div key={m.id} className="rounded-2xl border border-white/5 bg-ink/40 p-3">
                <p className="text-[11px] text-mist">
                  <b>{dayOf(m.kickoff_at, lang)} · {timeOf(m.kickoff_at)}</b> · {m.competition}
                  {m.status === "live" && <span className="ml-2 font-bold text-rose-300">{t("LIVE")}</span>}
                  {(m.status === "postponed" || m.status === "cancelled") && <span className="ml-2 font-bold text-amber-200">{t(m.status === "postponed" ? "Postponed" : "Cancelled")}: {t("0 points for everyone")}</span>}
                </p>
                <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <span className="flex min-w-0 items-center justify-end gap-2 text-right">
                    <span className="truncate text-sm font-semibold">{m.home_team}</span>
                    <Crest src={m.home_crest} name={m.home_team} size={22} />
                  </span>
                  <span className="min-w-12 rounded-xl bg-white/5 px-2 py-1 text-center text-sm font-extrabold">{done ? `${m.home_score} - ${m.away_score}` : "vs"}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <Crest src={m.away_crest} name={m.away_team} size={22} />
                    <span className="truncate text-sm font-semibold">{m.away_team}</span>
                  </span>
                </div>
                {done && m.status === "finished" && c.props.includes("ht") && (
                  <p className="mt-1 text-center text-[11px] text-mist">
                    {m.ht_home_score != null && m.ht_away_score != null ? `${t("Half-time")} ${m.ht_home_score} - ${m.ht_away_score}` : t("No half-time score: the half-time pick counts 0 for everyone")}
                  </p>
                )}
                {(
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {c.entries.map((e) => {
                      const p = e.picks?.find((x) => x.match_id === m.id);
                      if (!p) return null;
                      const pts = p.points;
                      const tone = pts === null ? "border-white/10 text-mist" : pts >= 3 ? "border-emerald-300/40 bg-emerald-300/10 text-emerald-100" : pts > 0 ? "border-lilac/40 bg-lilac/10 text-white" : "border-white/10 text-mist";
                      return (
                        <span key={e.username} className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tone}`}>
                          {e.is_me ? t("You") : e.username} {p.home}-{p.away}
                          {c.props.length > 0 && ` (${propSummary(c.props, p, m.home_team, m.away_team)})`}
                          {pts !== null ? ` · ${pts}` : ""}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <HowToPlay game="challenge" className="mt-5" />
    </AppShell>
  );
}
