/** Loads one slip and draws its picture (server only). The caller decides who may see it. */
import { ImageResponse } from "next/og";
import { calculateMatchPoints, slamPoints } from "@/lib/scoring";
import { splitRoundName } from "@/lib/round-slots";
import { inviteLink } from "@/lib/referrals";
import { SITE_URL } from "@/lib/site";
import { unitsToEtb } from "@/lib/money";
import { maskPhone } from "@/lib/mask-phone";
import { ShareCardImage, SHARE_CARD_SIZE, type ShareCardData } from "@/lib/share-card";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = any;

/** The picture renderer reads PNG and JPEG only; anything else becomes the player's first letter. */
async function pictureData(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(png|jpe?g)/.test(type)) return null;
    return `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function loadSlipCard(
  client: Client,
  slipId: number,
  opts: { winner?: boolean; money?: (etb: number) => string } = {},
): Promise<ShareCardData | null> {
  const { data: slip } = await client.from("slips").select("id, round_id, user_id").eq("id", slipId).maybeSingle();
  if (!slip) return null;
  const [{ data: round }, { data: matches }, { data: picks }, { data: who }, { data: payouts }] = await Promise.all([
    client.from("rounds").select("name").eq("id", slip.round_id).single(),
    client.from("matches").select("id, home_team, away_team, kickoff_at, status, actual_home_score, actual_away_score").eq("round_id", slip.round_id).order("kickoff_at"),
    client.from("slip_picks").select("match_id, home, away").eq("slip_id", slipId),
    client.from("profiles").select("username, referral_code, phone_number, avatar_url").eq("id", slip.user_id).single(),
    client.from("wallet_ledger").select("amount_units").eq("slip_id", slipId).eq("kind", "payout"),
  ]);

  type M = { id: number; home_team: string; away_team: string; kickoff_at: string; status: string; actual_home_score: number | null; actual_away_score: number | null };
  const list = (matches ?? []) as M[];
  const pickOf = new Map(((picks ?? []) as { match_id: number; home: number; away: number }[]).map((p) => [p.match_id, p]));
  const kickoffs = list.filter((m) => !["postponed", "cancelled"].includes(m.status)).map((m) => new Date(m.kickoff_at).getTime());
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
  // Same total as My results: match points plus Slam Points for many correct results.
  const total = lines.reduce((s, l) => s + (l.points ?? 0), 0) + slamPoints(lines.filter((l) => (l.points ?? 0) > 0).length);
  const wonUnits = ((payouts ?? []) as { amount_units: number }[]).reduce((s, p) => s + Number(p.amount_units), 0);
  const money = opts.money ?? ((etb: number) => `${etb.toLocaleString("en-US")} ETB`);
  const name = splitRoundName(round?.name ?? "");
  const code = who?.referral_code as string | null | undefined;
  return {
    username: who?.username ?? "player",
    // the card's font has no Amharic letters: use the English half of the name
    roundName: name.sub || name.main,
    hideScores: kickoffs.length > 0 && Math.min(...kickoffs) > Date.now(),
    lines,
    total: played ? total : null,
    won: wonUnits > 0 ? money(unitsToEtb(wonUnits)) : null,
    // The winner's picture is about the winner: the public site, not their personal invite code.
    inviteUrl: opts.winner || !code ? SITE_URL : inviteLink(SITE_URL, code),
    winner: opts.winner ? { phone: maskPhone(who?.phone_number), avatar: await pictureData(who?.avatar_url) } : undefined,
  };
}

export function slipCardResponse(data: ShareCardData): ImageResponse {
  return new ImageResponse(<ShareCardImage {...data} />, { ...SHARE_CARD_SIZE, headers: { "cache-control": "private, no-store" } });
}
