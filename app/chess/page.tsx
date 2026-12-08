import { getT, getFormats } from "@/lib/i18n-server";
import { HowToPlay } from "@/components/HowToPlay";
import Link from "next/link";
import { getMe } from "@/lib/me";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import type { OpenChessGame } from "@/lib/chess";
import { ChessLobby } from "./ChessLobby";

export const metadata = { title: "Chess 1 vs 1 · GebetaSoccer" };
export const dynamic = "force-dynamic";

interface MyChessGame {
  code: string;
  status: string;
  stake_units: number;
  creator: string;
  opponent: string | null;
  i_won: boolean | null;
  result: string | null;
}

const STATUS: Record<string, [string, string]> = {
  open: ["Waiting for an opponent", "bg-lilac/20 text-lilac-soft"],
  live: ["Playing", "bg-rose-400/15 text-rose-200"],
  settled: ["Finished", "bg-white/10 text-mist"],
  cancelled: ["Cancelled", "bg-white/10 text-mist"],
};

export default async function ChessPage() {
  const { etbLabel } = await getFormats();
  const me = await getMe("/chess");
  const supabase = await createClient();
  const t = await getT();
  const [{ data }, { data: openData }] = await Promise.all([supabase.rpc("chess_my_games"), supabase.rpc("chess_open_games")]);
  const openGames = ((openData ?? []) as OpenChessGame[]).map((g) => ({ ...g, stake_units: Number(g.stake_units) }));
  const games = ((data ?? []) as MyChessGame[]).map((g) => ({ ...g, stake_units: Number(g.stake_units) }));
  const card = "rounded-[2rem] border border-white/5 bg-card/60 p-5 sm:p-6";

  return (
    <AppShell title="Chess 1 vs 1" next="/chess">
      <HowToPlay game="chess" open />
      <section className="relative mb-5 overflow-hidden rounded-[2rem] border border-lilac/20 bg-gradient-to-br from-[#2f7d17] via-card to-ink p-6">
        <div className="animate-glow pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-lilac/30 blur-3xl" />
        <h2 className="relative text-xl font-extrabold sm:text-2xl">♞ {t("Chess 1 vs 1")}</h2>
        <p className="relative mt-2 max-w-xl text-sm text-mist">
          {t("Full chess with real rules: castling, en passant, promotion, check and checkmate, all checked by the server. Colours are drawn at random. Checkmate your opponent to win their stake (minus a 10% fee on the winnings). A draw returns both stakes. 2 minutes per move; running out of time loses.")}
        </p>
      </section>

      <section className={`${card} mb-5`}>
        <h2 className="mb-4 text-lg font-extrabold">{t("New game")}</h2>
        {me.phone_verified_at ? (
          <ChessLobby balanceEtb={Math.round(me.balance_units * 200)} />
        ) : (
          <p className="text-sm text-mist">{t("Confirm your phone number first.")} <Link href="/profile" className="font-bold text-lilac">{t("Go to Profile")}</Link></p>
        )}
      </section>

      {openGames.length > 0 && (
        <section className={`${card} mb-5`}>
          <h2 className="mb-1 text-lg font-extrabold">{t("Players waiting for an opponent")}</h2>
          <p className="mb-3 text-xs text-mist">{t("Join a real player. Colours are drawn at random.")}</p>
          <ul className="divide-y divide-white/5">
            {openGames.map((g) => (
              <li key={g.code}>
                <Link href={`/chess/${g.code}`} className="flex items-center gap-3 py-3 hover:opacity-90">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">{g.creator}</p>
                    <p className="text-xs text-mist">{t("Waiting {n} min", { n: Math.max(1, Math.round(g.age_s / 60)) })} · {g.code}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-lilac px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink">{t("Join")} · {etbLabel(g.stake_units)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={card}>
        <h2 className="mb-3 text-lg font-extrabold">{t("My games")}</h2>
        {games.length === 0 ? (
          <p className="text-sm text-mist">{t("No games yet. Create one and send the link to a friend.")}</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {games.map((g) => {
              const [label, cls] = STATUS[g.status] ?? [g.status, "bg-white/10 text-mist"];
              return (
                <li key={g.code}>
                  <Link href={`/chess/${g.code}`} className="flex items-center gap-3 py-3 hover:opacity-90">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${cls}`}>{t(label)}</span>
                        <span className="text-[10px] font-bold uppercase tracking-widest text-mist">{g.code}</span>
                      </div>
                      <p className="mt-1 text-sm font-bold">{g.creator} vs {g.opponent ?? "…"}</p>
                      <p className="text-xs text-mist">{t("Stake")} {etbLabel(g.stake_units)}</p>
                    </div>
                    <div className="shrink-0 text-right text-sm font-extrabold">
                      {g.status === "settled" && (g.result === "draw" ? <span>{t("Draw")}</span> : g.i_won ? <span className="text-emerald-200">{t("Won")}</span> : <span className="text-rose-200">{t("Lost")}</span>)}
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </AppShell>
  );
}
