/**
 * The whole match-sync job (scores, settling, auto rounds, renewals, digest). Used by the cron endpoint
 * (/api/sync-matches) and by the on-demand kick (/api/sync-kick).
 */
import { syncMatches } from "@/lib/football/sync";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushNotifications } from "@/lib/notify";
import { settleDueRounds } from "@/lib/round-settle";
import { createDueAutoRounds } from "@/lib/auto-rounds";
import { sendRoundAlerts, sendRoundProgress } from "@/lib/round-alerts-send";
import { sendDailyGames } from "@/lib/daily-games";
import { sendSignupReminders } from "@/lib/signup-reminders";
import { sendDepositNudges } from "@/lib/deposit-nudges";
import { sendWithdrawalDigest } from "@/lib/withdrawal-digest";
import { releaseCollectorCommissions } from "@/lib/collector-commission";

export async function runSyncPipeline(opts: { competitions?: string[]; daysBack?: number; daysAhead?: number } = {}) {
  const result = await syncMatches(opts);
    // Private challenges whose matches are over get paid (or refunded) right away.
    const { data: settled } = await createAdminClient().rpc("settle_due_challenges");
    // Quiz Royale rooms that finished (or never started) are paid or refunded too.
    const { data: royaleSettled } = await createAdminClient().rpc("settle_due_royale");
    // Survivor pools: finished match days are resolved, the next day opens, pots are paid.
    const { data: survivorSettled } = await createAdminClient().rpc("settle_due_survivor");
    // Gebeta games: unjoined ones are refunded, a player who ran out of time loses.
    const { data: gebetaSettled } = await createAdminClient().rpc("settle_due_gebeta");
    // Dama games: same clean-up.
    const { data: damaSettled } = await createAdminClient().rpc("settle_due_dama");
    // Chess games: same clean-up.
    const { data: chessSettled } = await createAdminClient().rpc("settle_due_chess");
    // Rounds marked "settle automatically" whose matches are all over get paid too.
    let roundsSettled: string[] = [];
    try {
      roundsSettled = await settleDueRounds();
    } catch (e) {
      roundsSettled = [`round settle error: ${(e as Error).message}`];
    }
    if (Number(settled) > 0 || Number(royaleSettled) > 0 || Number(survivorSettled) > 0 || Number(gebetaSettled) > 0 || Number(damaSettled) > 0 || Number(chessSettled) > 0 || roundsSettled.length > 0) await pushNotifications();
    // Morning / Evening / Night rounds (EAT) open by themselves when a slot has 10 matches.
    const autoRounds = await createDueAutoRounds();
    // "Closes soon" and "matches are live", once per round, to the channel and to players.
    const alerts = [...(await sendRoundAlerts()), ...(await sendRoundProgress()), ...(await sendDailyGames())];
    // Every 4th week in a row with a finished paid round earns a small bonus (0092).
    const streak = await createAdminClient().rpc("pay_streak_bonuses");
    if (streak.error) console.error("streak bonus (was 0092 run?):", streak.error.message);
    else if (Number(streak.data) > 0) await pushNotifications();
    // One reminder to people who stopped half-way through signing up in the bot.
    let signupReminders = 0;
    try {
      signupReminders = await sendSignupReminders();
    } catch (e) {
      console.error("signup reminders:", (e as Error).message);
    }
    // A weekly reminder to players who joined but never deposited (max 4 each; /stop turns it off).
    let depositNudges = 0;
    try {
      depositNudges = await sendDepositNudges();
    } catch (e) {
      console.error("deposit nudges:", (e as Error).message);
    }
    // Gebeta Premium renewals (from the wallet; ends quietly when there aren't enough Units).
    let premiumRenewed = 0;
    try {
      const { data: n } = await createAdminClient().rpc("renew_due_subscriptions");
      premiumRenewed = Number(n ?? 0);
      await pushNotifications();
    } catch {
      /* 0031 not run yet */
    }
    // Collectors' held commission (21 days): paid, or cancelled when too much of the batch left early.
    let collectorCommission = { released: 0, cancelled: 0 };
    try {
      collectorCommission = await releaseCollectorCommissions();
    } catch (e) {
      console.error("collector commission:", (e as Error).message);
    }
    // Daily message to the admins: withdrawals waiting to be paid.
    let withdrawalDigest = "";
    try {
      withdrawalDigest = await sendWithdrawalDigest();
    } catch (e) {
      withdrawalDigest = `digest error: ${(e as Error).message}`;
    }
  await createAdminClient().rpc("sync_mark_ran");
  return { body: { ...result, challengesSettled: Number(settled ?? 0), roundsSettled, autoRounds, alerts, signupReminders, depositNudges, premiumRenewed, collectorCommission, withdrawalDigest }, status: result.ok ? 200 : 207 };
}
