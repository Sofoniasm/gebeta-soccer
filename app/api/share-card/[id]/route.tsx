import { ImageResponse } from "next/og";
import { createClient } from "@/lib/supabase/server";
import { getFormats } from "@/lib/i18n-server";
import { inviteLink } from "@/lib/referrals";
import { splitRoundName } from "@/lib/round-slots";
import { calculateMatchPoints } from "@/lib/scoring";
import { SITE_URL } from "@/lib/site";
import { unitsToEtb } from "@/lib/money";
import { ShareCardImage, SHARE_CARD_SIZE } from "@/lib/share-card";

export const dynamic = "force-dynamic";

/** The share picture of ONE OF YOUR OWN slips (row security: you can only read your own). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const slipId = Number((await params).id);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !Number.isInteger(slipId)) return new Response("Not found", { status: 404 });
  const { data: slip } = await supabase.from("slips").select("id, round_id, user_id").eq("id", slipId).eq("user_id", user.id).maybeSingle();
  if (!slip) return new Response("Not found", { status: 404 });

  const [{ data: round }, { data: matches }, { data: picks }, { data: me }, { data: payouts }] = await Promise.all([
    supabase.from("rounds").select("name").eq("id", slip.round_id).single(),
    supabase.from("matches").select("id, home_team, away_team, kickoff_at, status, actual_home_score, actual_away_score").eq("round_id", slip.round_id).order("kickoff_at"),
    supabase.from("slip_picks").select("match_id, home, away").eq("slip_id", slipId),
    supabase.from("profiles").select("username, referral_code").eq("id", user.id).single(),
    supabase.from("wallet_ledger").select("amount_units").eq("user_id", user.id).eq("slip_id", slipId).eq("kind", "payout"),
  ]);

  type M = { id: number; home_team: string; away_team: string; kickoff_at: string; status: string; actual_home_score: number | null; actual_away_score: number | null };
  const list = (matches ?? []) as M[];
  const pickOf = new Map(((picks ?? []) as { match_id: number; home: number; away: number }[]).map((p) => [p.match_id, p]));
  const kickoffs = list.filter((m) => !["postponed", "cancelled"].includes(m.status)).map((m) => new Date(m.kickoff_at).getTime());
  const hideScores = kickoffs.length > 0 && Math.min(...kickoffs) > Date.now();

  const lines = list.map((m) => {
    const p = pickOf.get(m.id);
    const done = m.status === "finished" && m.actual_home_score !== null && m.actual_away_score !== null;
    return {
      home: m.home_team,
      away: m.away_team,
      score: p ? `${p.home} - ${p.away}` : "-",
      points: p && done ? calculateMatchPoints(p.home, p.away, m.actual_home_score!, m.actual_away_score!) : null,
    };
  });
  const played = lines.some((l) => l.points !== null);
  const wonUnits = ((payouts ?? []) as { amount_units: number }[]).reduce((s, p) => s + Number(p.amount_units), 0);
  const { formatEtb } = await getFormats();
  const roundName = splitRoundName(round?.name ?? "");
  const code = me?.referral_code as string | null | undefined;

  return new ImageResponse(
    (
      <ShareCardImage
        username={me?.username ?? "player"}
        // the card's font has no Amharic letters: use the English half of the name
        roundName={roundName.sub || roundName.main}
        hideScores={hideScores}
        lines={lines}
        total={played ? lines.reduce((s, l) => s + (l.points ?? 0), 0) : null}
        won={wonUnits > 0 ? formatEtb(unitsToEtb(wonUnits)).replace("ብር", "ETB") : null}
        inviteUrl={code ? inviteLink(SITE_URL, code) : SITE_URL}
      />
    ),
    { ...SHARE_CARD_SIZE, headers: { "cache-control": "private, no-store" } },
  );
}
