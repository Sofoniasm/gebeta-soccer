/**
 * Settle one main-pool round: score every slip, pay the winners (own stake back + 70% of the other stakes, winning
 * bar applies), tell everyone their result and settle the round's private
 * leagues. Only one player in the round (any number of slips): every stake is
 * refunded in full, no house fee, no winner. Used by the admin "Settle" button and by the automatic sync for
 * rounds marked "settle automatically". Server only.
 */
import { sendResultPictures } from "@/lib/result-pictures";
import { freeMinPlayers, isFreeRound } from "@/lib/free-round";
import { DEFAULT_BOT_LANG } from "@/lib/i18n/player-lang";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeSlipSettlement } from "@/lib/slip-settle";
import { settleLeague } from "@/lib/league-settle";
import { formatUnits } from "@/lib/money";
import { soloRefunds } from "@/lib/solo";
import { buildRoundRecaps, type Lang } from "@/lib/round-recap";
import { buildWinnersPost } from "@/lib/channel-post";
import { sendChannelMessage, telegramMiniApp, telegramUsdChannel, TELEGRAM_BOT_USERNAME } from "@/lib/telegram";
import { usdPerUnit } from "@/lib/notify";
import { testRoundIds } from "@/lib/rounds";
import { SITE_URL } from "@/lib/site";

export interface RoundSettleResult {
  ok: boolean;
  message: string;
}

/** True when every match is over (finished with a score, or called off). */
export function roundIsComplete(list: { status: string; actual_home_score: number | null; actual_away_score: number | null }[]): string | null {
  if (list.length === 0) return "This round has no matches.";
  const unfinished = list.filter((m) => !["finished", "cancelled", "postponed"].includes(m.status));
  if (unfinished.length > 0) return `${unfinished.length} match(es) not finished yet. Sync or enter scores first.`;
  const missing = list.filter((m) => m.status === "finished" && (m.actual_home_score === null || m.actual_away_score === null));
  if (missing.length > 0) return `${missing.length} finished match(es) have no score. Enter them first.`;
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;
type Settle = Awaited<ReturnType<typeof computeSlipSettlement>>;

async function sendRoundRecaps(
  admin: Admin,
  roundName: string,
  result: Settle["result"],
  slips: Settle["slips"],
  slipById: Settle["slipById"],
  payouts: Settle["payouts"],
  picks: Settle["picks"],
  roundId: number,
  solo: boolean,
  noFreePrize?: number,
) {
  if (result.standings.length === 0) return;
  const userIds = [...new Set(slips.map((s) => s.user_id))];
  const [{ data: matchData }, { data: profs }] = await Promise.all([
    admin.from("matches").select("id, home_team, away_team, actual_home_score, actual_away_score").eq("round_id", roundId),
    admin.from("profiles").select("id, telegram_user_id").in("id", userIds),
  ]);
  const chatOf = new Map(((profs ?? []) as { id: string; telegram_user_id: number | null }[]).filter((p) => p.telegram_user_id).map((p) => [p.id, Number(p.telegram_user_id)]));
  const { data: prefs } = chatOf.size
    ? await admin.from("telegram_prefs").select("chat_id, lang").in("chat_id", [...chatOf.values()])
    : { data: [] };
  const langByChat = new Map(((prefs ?? []) as { chat_id: number; lang: Lang }[]).map((p) => [Number(p.chat_id), p.lang]));
  const notes = buildRoundRecaps({
    roundName,
    standings: result.standings.map((s) => ({ slipId: s.userId, rank: s.rank, totalPoints: s.totalPoints, exactScores: s.exactScores, correctResults: s.correctResults })),
    slips: new Map([...slipById].map(([id, s]) => [id, { user_id: s.user_id, slip_no: s.slip_no }])),
    picks,
    pointsByPick: new Map(result.pointsByPrediction.map((p) => [p.predictionId, p.points])),
    matches: new Map(((matchData ?? []) as { id: number; home_team: string; away_team: string; actual_home_score: number | null; actual_away_score: number | null }[]).map((m) => [m.id, m])),
    payoutBySlip: new Map(payouts.map((p) => [String(p.slip.id), p.units])),
    langOf: (uid) => {
      const chat = chatOf.get(uid);
      return chat === undefined ? "en" : (langByChat.get(chat) ?? DEFAULT_BOT_LANG);
    },
    soloRefund: solo,
    noFreePrize,
  });
  if (notes.length) await admin.from("notifications").insert(notes);
}

/** After a round settles: tell the public channel who won and how much. Skipped for test rounds, solo refunds and rounds with no winner. Never throws. */
async function postWinnersToChannel(admin: Admin, roundId: number, roundName: string, result: Settle["result"], slips: Settle["slips"], payouts: Settle["payouts"], free = false) {
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) return;
    if ((await testRoundIds(admin, [roundId])).has(roundId)) return; // test rounds are never public
    // An abroad (dollar) round is announced in English, in dollars, in the separate abroad channel; never in the Ethiopian one.
    const { data: rm } = await admin.from("rounds").select("market").eq("id", roundId).maybeSingle();
    const abroad = rm?.market === "USD";
    const usdChannel = telegramUsdChannel();
    if (abroad && !usdChannel) return;
    const post = buildWinnersPost({
      usdPerUnit: abroad ? await usdPerUnit(admin) : undefined,
      roundName,
      winners: payouts.map((p) => ({ username: p.slip.username, units: p.units, rank: p.rank })),
      poolUnits: result.poolUnits,
      free,
      players: new Set(slips.map((s) => s.user_id)).size,
      siteUrl: SITE_URL,
      botUsername: TELEGRAM_BOT_USERNAME,
      miniAppName: telegramMiniApp(),
    });
    if (!post) return;
    const res = await sendChannelMessage(post.text, { reply_markup: post.reply_markup, disable_web_page_preview: true, ...(abroad ? { chat_id: usdChannel } : {}) });
    if (!res.ok) console.error(`[channel] winners post failed for round ${roundId}:`, res.description);
  } catch (e) {
    console.error("[channel] winners post:", (e as Error).message); // never undo a settled round over a post
  }
}

export async function settleRoundNow(roundId: number, adminId: string | null): Promise<RoundSettleResult> {
  const admin = createAdminClient();
  const { data: round } = await admin.from("rounds").select("*").eq("id", roundId).single();
  if (!round) return { ok: false, message: "Round not found." };
  if (!["open", "locked"].includes(round.status)) return { ok: false, message: `Round already ${round.status}.` };

  const { data: matches } = await admin.from("matches").select("status, actual_home_score, actual_away_score").eq("round_id", roundId);
  const problem = roundIsComplete((matches ?? []) as { status: string; actual_home_score: number | null; actual_away_score: number | null }[]);
  if (problem) return { ok: false, message: problem };

  // Every slip is an entrant (slips are always complete).
  const { result, slips, slipById, payouts, picks, solo } = await computeSlipSettlement(admin, round);

  const { error } = await admin.rpc("settle_round_slips", {
    p_round_id: roundId,
    p_points: result.pointsByPrediction.map((p) => ({ pick_id: p.predictionId, points: p.points })),
    p_slams: result.slams.map((x) => ({ slip_id: Number(x.userId), slam_points: x.slamPoints })),
    p_payouts: payouts.map((p) => ({ slip_id: p.slip.id, units: p.units, rank: p.rank })),
    p_admin_id: adminId,
  });
  if (error) return { ok: false, message: error.message };

  const free = isFreeRound(round);
  const players = new Set(slips.map((s) => s.user_id)).size;
  const tooFew = free && players < freeMinPlayers(round);

  // Personal recap for every player (one message each, in their bot language).
  const roundName = (round.name as string) || `Round ${roundId}`;
  try {
    await sendRoundRecaps(admin, roundName, result, slips, slipById, payouts, picks, roundId, solo, tooFew ? freeMinPlayers(round) : undefined);
  } catch (e) {
    console.error("round recaps:", (e as Error).message); // never undo a settled round over a message
  }

  // Each player's own slip and the winner's, as pictures on Telegram.
  if (!solo && payouts.length > 0 && !(await testRoundIds(admin, [roundId])).has(roundId)) {
    await sendResultPictures(admin, roundId, result.standings.map((s) => ({ slipId: s.userId, rank: s.rank })));
  }

  // Public winners post (usernames and amounts only), once, right after settlement.
  if (!solo) await postWinnersToChannel(admin, roundId, roundName, result, slips, payouts, free);

  // Private leagues on this round are settled in the same step.
  const { data: openLeagues } = await admin.from("leagues").select("id").eq("round_id", roundId).eq("status", "open");
  const leagueMsgs: string[] = [];
  for (const l of (openLeagues ?? []) as { id: number }[]) {
    const r = await settleLeague(l.id, adminId);
    leagueMsgs.push(r.message);
  }

  const leaguesText = leagueMsgs.length ? ` Leagues: ${leagueMsgs.join(" ")}` : "";
  if (solo) {
    const refunded = soloRefunds(slips.map((s) => ({ userId: s.user_id, units: Number(round.entry_fee_units) })))?.[0]?.units ?? 0;
    return {
      ok: true,
      message: `${roundName} settled with only one player (${slips[0]?.username ?? "player"}, ${slips.length} slip${slips.length === 1 ? "" : "s"}): ${formatUnits(refunded)} refunded in full, no house fee.${leaguesText}`,
    };
  }
  const winners = payouts.length;
  const paid = payouts.reduce((sum, p) => sum + p.units, 0);
  if (free) {
    return {
      ok: true,
      message: tooFew
        ? `${roundName} settled. Free round with ${players} player(s), fewer than ${freeMinPlayers(round)}: no prize paid.`
        : `${roundName} settled. Free round: paid ${winners} winning slip${winners === 1 ? "" : "s"} ${formatUnits(paid)} from the house.${leaguesText}`,
    };
  }
  return {
    ok: true,
    message:
      (result.barMet
        ? `${roundName} settled. Pool ${formatUnits(result.poolUnits)}, paid ${winners} winning slip${winners === 1 ? "" : "s"} ${formatUnits(paid)}, house ${formatUnits(result.houseUnits)}.`
        : `${roundName} settled with no winner (best slip ${result.topMatchPoints}, bar more than ${result.winningBar}). House keeps the pool: ${formatUnits(result.houseUnits)}.`) +
      leaguesText,
  };
}

/** Automatic sync: settle every open/locked round marked auto_settle whose matches are all over. */
export async function settleDueRounds(): Promise<string[]> {
  const admin = createAdminClient();
  const { data: rounds } = await admin.from("rounds").select("id").in("status", ["open", "locked"]).eq("auto_settle", true);
  const out: string[] = [];
  for (const r of (rounds ?? []) as { id: number }[]) {
    const { data: matches } = await admin.from("matches").select("status, actual_home_score, actual_away_score").eq("round_id", r.id);
    if (roundIsComplete((matches ?? []) as { status: string; actual_home_score: number | null; actual_away_score: number | null }[])) continue;
    const res = await settleRoundNow(r.id, null);
    out.push(res.message);
  }
  return out;
}
