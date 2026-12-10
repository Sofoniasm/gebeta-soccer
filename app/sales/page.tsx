import { getT, getFormats } from "@/lib/i18n-server";
import Link from "next/link";
import { getMe } from "@/lib/me";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/site";
import { inviteLink, salesScore } from "@/lib/referrals";
import { AppShell } from "@/components/AppShell";
import { CopyLink } from "./CopyLink";

export const metadata = { title: "Invite friends · GebetaSoccer" };
export const dynamic = "force-dynamic";

const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";

interface Sales {
  code: string | null;
  referred: number;
  active: number;
  wins: number;
  total_units: number;
  earnings: { at: string; amount_units: number; stake_units: number; label: string | null; kind: "round" | "challenge"; player: string }[];
  players: { username: string; joined_at: string | null; games: number; wins: number; earned: number }[];
}

interface Activity {
  at: string;
  player: string;
  kind: "entry_fee" | "payout" | "refund";
  units: number;
  label: string | null;
}

const ACTIVITY_TEXT: Record<Activity["kind"], string> = { entry_fee: "placed a bet", payout: "won", refund: "got a refund" };

export default async function SalesPage() {
  const { etbLabel, formatUnits, unitsLabel, formatKickoff } = await getFormats();
  const me = await getMe("/sales");
  const supabase = await createClient();
  const t = await getT();
  // Only the signed-in player's own friends and numbers (security-definer RPC).
  const [{ data, error }, { data: activityData }] = await Promise.all([supabase.rpc("get_my_sales"), supabase.rpc("get_my_referral_activity")]);
  const activity = ((activityData ?? []) as Activity[]).map((a) => ({ ...a, units: Math.abs(Number(a.units)) }));
  const s = (data ?? { code: me.referral_code, referred: 0, active: 0, wins: 0, total_units: 0, earnings: [], players: [] }) as Sales;
  const code = s.code ?? me.referral_code;
  const total = Number(s.total_units);
  const { data: collectorData } = await supabase.rpc("collector_overview");
  const isCollector = !!(collectorData as { collector?: boolean } | null)?.collector;
  const score = salesScore(Number(s.referred), Number(s.active), Number(s.wins));

  return (
    <AppShell title="Invite friends" next="/sales">
      {error && <p className="mb-5 rounded-2xl border border-rose-300/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">{t("Could not load your numbers. Please try again later.")}</p>}

      {isCollector && (
        <Link href="/sales/collect" className="mb-5 flex items-center justify-between rounded-[2rem] border border-lilac/30 bg-lilac/10 px-6 py-4 text-sm font-bold hover:bg-lilac/15">
          <span>💵 {t("Collect deposits for your players")}</span>
          <span className="text-lilac">→</span>
        </Link>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className={card}>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">{t("Your code")}</p>
          {code ? (
            <>
              <p className="mt-1 text-4xl font-extrabold tracking-wider">{code}</p>
              <p className="mt-3 text-sm text-mist">{t("Send this link to your friends. Everyone who signs up with it is on your list.")}</p>
              <div className="mt-4">
                <CopyLink url={inviteLink(SITE_URL, code)} />
              </div>
            </>
          ) : (
            <p className="mt-2 text-sm text-mist">{t("Your code is being prepared. Please check again soon.")}</p>
          )}
        </section>

        <section className={card}>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">{t("Friends")}</p>
              <p className="mt-1 text-3xl font-extrabold">{Number(s.referred)}</p>
              <p className="text-xs text-mist">{t("{n} played", { n: Number(s.active) })}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">{t("Their wins")}</p>
              <p className="mt-1 text-3xl font-extrabold">{Number(s.wins)}</p>
              <p className="text-xs text-mist">{t("paid you")}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">{t("You earned")}</p>
              <p className="mt-1 text-xl font-extrabold">{unitsLabel(total)}</p>
              <p className="text-xs text-mist">{etbLabel(total)}</p>
            </div>
          </div>
          <div className="mt-4 rounded-2xl bg-lilac/10 p-3 text-sm">
            <p>
              <b>{t("Sales level: {level}", { level: t(score.level) })}</b> · {t("{n} points", { n: score.points })}
            </p>
            <p className="text-xs text-mist">
              {score.next ? t("{n} more points to {level}.", { n: score.toNext, level: t(score.next) }) : t("You are at the top level.")} {t("1 point per friend, 2 per friend who plays, 5 per friend win. The level is for show; it gives no extra money.")}
            </p>
          </div>
        </section>
      </div>

      <section className={`${card} mt-5`}>
        <h2 className="text-lg font-extrabold">{t("How you earn")}</h2>
        <div className="mt-2 space-y-1 text-sm text-mist">
          <p>• {t("You earn only from friends you invited yourself, one level.")}</p>
          <p>• {t("When a friend wins a round or a challenge, you get 5% (rounds) or 2% (challenges) of the house's share of their bet. It is paid into your wallet, never taken from your friend's prize.")}</p>
          <p>• {t("If your friend loses, or the bet is refunded, you earn nothing for that game.")}</p>
          <p>• {t("Daily limit: you can earn up to 2.5 Units (500 ETB) of commission per day. Anything above that day's limit is not paid.")}</p>
          <p>
            • {t("You can also play yourself. To cash out, use the normal withdrawal.")} <Link href="/wallet" className="font-semibold text-lilac">{t("Wallet")}</Link>
          </p>
        </div>
      </section>

      <section className={`${card} mt-5`}>
        <h2 className="mb-3 text-lg font-extrabold">{t("Your friends ({n})", { n: s.players.length })}</h2>
        {s.players.length === 0 ? (
          <p className="text-sm text-mist">{t("Nobody yet. Share your link to start.")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  {["Friend", "Joined", "Games", "Wins", "You earned"].map((h) => (
                    <th key={h} className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-mist">{t(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.players.map((p) => (
                  <tr key={p.username} className="border-t border-white/5">
                    <td className="px-2 py-2 font-bold">{p.username}</td>
                    <td className="px-2 py-2">{p.joined_at ? formatKickoff(p.joined_at) : "—"}</td>
                    <td className="px-2 py-2">{Number(p.games)}</td>
                    <td className="px-2 py-2">{Number(p.wins)}</td>
                    <td className="px-2 py-2 font-bold text-emerald-200">{formatUnits(Number(p.earned))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className={`${card} mt-5`}>
        <h2 className="mb-1 text-lg font-extrabold">{t("What your friends did")}</h2>
        <p className="mb-3 text-xs text-mist">{t("Their bets, wins and refunds, newest first. You never see their picks or scores. You earn only when a friend wins a round or challenge.")}</p>
        {activity.length === 0 ? (
          <p className="text-sm text-mist">{t("Nothing yet. When a friend places a bet or wins, it shows here and you get a notification.")}</p>
        ) : (
          <div className="space-y-2">
            {activity.map((a, i) => (
              <div key={i} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/5 bg-ink/40 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    {a.player} <span className="font-semibold text-mist">{t(ACTIVITY_TEXT[a.kind])}</span>
                  </p>
                  <p className="truncate text-xs text-mist">{formatKickoff(a.at)}{a.label ? ` · ${a.label}` : ""}</p>
                </div>
                <p className={`font-extrabold ${a.kind === "payout" ? "text-emerald-200" : ""}`}>{a.kind === "entry_fee" ? "" : "+"}{formatUnits(a.units)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`${card} mt-5`}>
        <h2 className="mb-3 text-lg font-extrabold">{t("Your commission")}</h2>
        {s.earnings.length === 0 ? (
          <p className="text-sm text-mist">{t("No commission yet. You earn when a friend wins a settled round or challenge.")}</p>
        ) : (
          <div className="space-y-2">
            {s.earnings.map((e, i) => (
              <div key={i} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/5 bg-ink/40 p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{e.player} {t("won")} · {e.label ?? t(e.kind === "challenge" ? "Challenge" : "Round")}</p>
                  <p className="text-xs text-mist">{formatKickoff(e.at)} · {t("their stake {amount}", { amount: formatUnits(Number(e.stake_units)) })}</p>
                </div>
                <p className="font-extrabold text-emerald-200">+{formatUnits(Number(e.amount_units))}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </AppShell>
  );
}
