"use server";

/**
 * Admin-only server actions. Every action first checks the caller is an
 * admin (profiles.is_admin), then uses the secret-key client.
 * Results are shown via ?msg= / ?err= on /admin.
 */
import { DEFAULT_FREE_MIN_PLAYERS, DEFAULT_FREE_PRIZE_UNITS } from "@/lib/free-round";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ETB_PER_UNIT } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncMatches } from "@/lib/football/sync";
import { formatUnits } from "@/lib/money";
import { pushNotifications } from "@/lib/notify";
import { settleLeague } from "@/lib/league-settle";
import { createDueAutoRounds } from "@/lib/auto-rounds";
import { settleDueRounds, settleRoundNow } from "@/lib/round-settle";
import { createResetCode, deliverResetCode } from "@/lib/password-reset";
import { sendChannelMessage, telegramChannel, telegramMiniApp, TELEGRAM_BOT_USERNAME } from "@/lib/telegram";
import { buttonRow } from "@/lib/channel-post";
import { checkFacebookPage, postToFacebookPage } from "@/lib/facebook";
import { SITE_URL } from "@/lib/site";
import { dueDepositNudgeCount, isNudgeHour, runDepositNudges, sendDepositNudgeTest } from "@/lib/deposit-nudges";
import { normalizeReferralCode } from "@/lib/referrals";
import { normalizeEthiopianPhone } from "@/lib/phone";

async function requireAdmin(): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin");
  const { data: profile } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single();
  if (!profile?.is_admin) redirect("/dashboard");
  return user.id;
}

async function done(kind: "msg" | "err", text: string, extra = ""): Promise<never> {
  // Go back to whichever admin page the button was on (Rounds, Players, …).
  let path = "/admin";
  try {
    const ref = (await headers()).get("referer");
    if (ref) {
      const u = new URL(ref);
      if (u.pathname.startsWith("/admin")) {
        path = u.pathname;
        const r = u.searchParams.get("round");
        if (r && !extra.includes("round=")) extra += `&round=${encodeURIComponent(r)}`;
      }
    }
  } catch {
    /* keep default */
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/leaderboard");
  revalidatePath("/wallet");
  revalidatePath("/");
  redirect(`${path}?${kind}=${encodeURIComponent(text)}${extra}`);
}

// ------------------------------------------------------------ wallets
/** Manual Telegram deposit / deduction: 1–50 units per transaction. */
export async function adjustUnits(formData: FormData) {
  const adminId = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const op = String(formData.get("op") ?? "add");
  const units = Number(formData.get("units"));
  const note = String(formData.get("note") ?? "").trim();
  const q = String(formData.get("q") ?? "");
  const back = q ? `&q=${encodeURIComponent(q)}` : "";

  if (!userId) return done("err", "No player selected.", back);
  if (!Number.isFinite(units) || units <= 0 || units > 50) return done("err", "Enter between 1 and 50 units.", back);

  // Corrections and bonuses only. Real money in goes through Admin -> Deposits.
  const reference = note ? `Correction by admin — ${note}` : "Correction by admin";
  const { error } = await createAdminClient().rpc(op === "deduct" ? "admin_deduct_units" : "admin_add_correction", {
    p_user_id: userId,
    p_units: units,
    p_reference: reference,
    p_admin_id: adminId,
  });
  if (error) {
    if (error.message.includes("admin_add_correction")) return done("err", "Run the 0034 SQL first.", back);
    return done("err", error.message.includes("insufficient") ? "Player doesn't have that many units." : error.message, back);
  }
  await pushNotifications([userId]);
  return done("msg", op === "deduct" ? `Deducted ${formatUnits(units)} (correction).` : `Added ${formatUnits(units)} as a correction / bonus (not a deposit).`, back);
}

// ------------------------------------------------------- login lock
/** Clear a player's wrong-password lock (phone, username and email logins). */
export async function unlockLogin(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const q = String(formData.get("q") ?? "");
  const back = q ? `&q=${encodeURIComponent(q)}` : "";
  if (!userId) return done("err", "No player selected.", back);

  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("username, phone_number, email").eq("id", userId).single();
  if (!p) return done("err", "Player not found.", back);
  const keys = [p.phone_number, p.username?.toLowerCase(), p.email?.toLowerCase()].filter(Boolean) as string[];
  for (const key of keys) {
    const { error } = await admin.rpc("clear_login_lock", { p_key: key });
    if (error) return done("err", error.message, back);
  }
  return done("msg", `Login unlocked for ${p.username}.`, back);
}

// ------------------------------------------------------------ matches
/** Pay out / refund private challenges, and settle auto-settle rounds, whose matches are over. Never blocks the caller. */
async function settleChallenges() {
  try {
    const { data } = await createAdminClient().rpc("settle_due_challenges");
    const rounds = await settleDueRounds();
    if (Number(data) > 0 || rounds.length > 0) await pushNotifications();
  } catch (e) {
    console.error("settle due:", (e as Error).message);
  }
}

export async function syncNow() {
  await requireAdmin();
  try {
    const r = await syncMatches({ daysBack: 1, daysAhead: 9 });
    await settleChallenges();
    const auto = await createDueAutoRounds();
    const autoNote = auto.length ? ` Automatic rounds: ${auto.join("; ")}.` : "";
    if (!r.ok) return done("err", `Sync finished with errors: ${r.errors.join(" | ")}${autoNote}`);
    return done("msg", `Synced ${r.upserted} matches (${r.competitions.join(", ")}, ${r.window.dateFrom} → ${r.window.dateTo}).${autoNote}`);
  } catch (e) {
    // redirect() throws internally — let it through.
    if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
    return done("err", (e as Error).message);
  }
}

// ------------------------------------------------------------- rounds
export async function createRound(formData: FormData) {
  await requireAdmin();
  const name = String(formData.get("name") ?? "").trim();
  const fee = Number(formData.get("entryFee") ?? 1);
  if (!name) return done("err", "Give the round a name, e.g. “Today's 10”.");
  if (!Number.isFinite(fee) || fee <= 0) return done("err", "Entry fee must be positive.");

  const autoSettle = formData.get("autoSettle") === "on";
  const market = formData.get("market") === "USD" ? "USD" : "ETB";
  const free = formData.get("free") === "on";
  const prize = Number(formData.get("freePrize") ?? DEFAULT_FREE_PRIZE_UNITS);
  const minPlayers = Math.round(Number(formData.get("freeMinPlayers") ?? DEFAULT_FREE_MIN_PLAYERS));
  if (free && !(prize > 0 && prize <= 100)) return done("err", "A free round's prize must be between 0.5 and 100 Units.");
  if (free && !(minPlayers >= 2)) return done("err", "A free round needs a minimum of at least 2 players.");
  const { data, error } = await createAdminClient()
    .from("rounds")
    .insert({ name, entry_fee_units: fee, status: "draft", auto_settle: autoSettle, ...(market === "USD" ? { market } : {}), ...(free ? { free_prize_units: prize, free_min_players: minPlayers } : {}) })
    .select("id")
    .single();
  if (error) return done("err", error.message.includes("auto_settle") ? "Run the 0024 SQL first (daily rounds)." : error.message.includes("free_") ? "Run the 0089 SQL first (free rounds)." : error.message);
  return done("msg", `${market === "USD" ? "Abroad (USD) round" : "Round"} “${name}” created as a draft. Add 5 to 10 matches, then open it for players.`, `&round=${data.id}`);
}

export async function setRoundStatus(formData: FormData) {
  await requireAdmin();
  const roundId = Number(formData.get("roundId"));
  const status = String(formData.get("status"));
  if (!["open", "locked", "cancelled"].includes(status)) return done("err", "Invalid status.");
  if (status === "cancelled") return done("err", "Cancelling (with refunds) isn’t supported yet.");

  const { error } = await createAdminClient()
    .from("rounds")
    .update({ status })
    .eq("id", roundId)
    .in("status", ["draft", "open", "locked"]);
  if (error) {
    const m = error.message.match(/needs 5 to 10 matches to open \(it has (\d+)\)/) ?? error.message.match(/needs exactly 10 matches to open \(it has (\d+)\)/);
    return done("err", m ? `A round needs 5 to 10 matches to open — this one has ${m[1]}. (If it has 5 to 9, run the 0048 SQL in Supabase.)` : error.message);
  }
  return done("msg", status === "open" ? "Round is open — players can now join and predict." : `Round is now ${status}.`);
}

export async function assignMatches(formData: FormData) {
  await requireAdmin();
  const roundId = Number(formData.get("roundId"));
  const ids = formData.getAll("matchId").map(Number).filter(Number.isFinite);
  if (ids.length === 0) return done("err", "Tick at least one match.");

  const { count } = await createAdminClient().from("matches").select("id", { count: "exact", head: true }).eq("round_id", roundId);
  const room = 10 - (count ?? 0);
  if (ids.length > room) {
    return done("err", room <= 0 ? "This round already has 10 matches." : `A round has at most 10 matches — you can add ${room} more (you ticked ${ids.length}).`);
  }

  const { error } = await createAdminClient()
    .from("matches")
    .update({ round_id: roundId })
    .in("id", ids)
    .is("round_id", null)
    .eq("status", "scheduled")
    .gt("kickoff_at", new Date().toISOString());
  if (error) return done("err", error.message);
  return done("msg", `Added ${ids.length} match${ids.length === 1 ? "" : "es"} to the round.`);
}

export async function removeMatch(formData: FormData) {
  await requireAdmin();
  const matchId = Number(formData.get("matchId"));
  const admin = createAdminClient();

  const { count } = await admin.from("predictions").select("id", { count: "exact", head: true }).eq("match_id", matchId);
  if ((count ?? 0) > 0) return done("err", "Players already predicted this match — it can’t be removed.");

  const { error } = await admin.from("matches").update({ round_id: null }).eq("id", matchId);
  if (error) return done("err", error.message);
  return done("msg", "Match removed from round.");
}

/** Manually set / correct a final score (if the API is late or wrong). */
export async function setScore(formData: FormData) {
  await requireAdmin();
  const matchId = Number(formData.get("matchId"));
  const homeRaw = String(formData.get("home") ?? "").trim();
  const awayRaw = String(formData.get("away") ?? "").trim();
  const home = Number(homeRaw);
  const away = Number(awayRaw);
  const status = String(formData.get("status") ?? "finished");

  // An empty box must not count as 0.
  if (status === "finished" && (homeRaw === "" || awayRaw === "" || !Number.isInteger(home) || !Number.isInteger(away) || home < 0 || away < 0)) {
    return done("err", "Type both scores (whole numbers) before pressing Save.");
  }

  // A final score before kickoff would close the match for players (and the slip can't be completed).
  if (status === "finished") {
    const { data: m } = await createAdminClient().from("matches").select("kickoff_at").eq("id", matchId).single();
    if (m && new Date(m.kickoff_at).getTime() > Date.now()) {
      return done("err", "This match hasn't kicked off yet. Enter the final score after the match (or mark it postponed).");
    }
  }

  const { error } = await createAdminClient()
    .from("matches")
    .update(
      status === "finished"
        ? { status, actual_home_score: home, actual_away_score: away, updated_at: new Date().toISOString() }
        : { status, actual_home_score: null, actual_away_score: null, ht_home_score: null, ht_away_score: null, updated_at: new Date().toISOString() }
    )
    .eq("id", matchId);
  if (error) return done("err", error.message);
  await settleChallenges();
  return done("msg", status === "finished" ? `Score saved: ${home} – ${away}.` : `Match marked ${status}.`);
}

// ------------------------------------------------------------ settle
export async function settle(formData: FormData) {
  const adminId = await requireAdmin();
  const r = await settleRoundNow(Number(formData.get("roundId")), adminId);
  if (r.ok) await pushNotifications();
  return done(r.ok ? "msg" : "err", r.message);
}

// ------------------------------------------------- sales & referrals
/** Give a player a referral code (makes them a salesperson). By user id, or by username / phone. */
export async function setReferralCode(formData: FormData) {
  await requireAdmin();
  const code = normalizeReferralCode(String(formData.get("code") ?? ""));
  if (!code) return done("err", "Code must be 3 to 20 letters or digits, e.g. LAKI10.");
  const admin = createAdminClient();
  let userId = String(formData.get("userId") ?? "").trim();
  if (!userId) {
    const who = String(formData.get("who") ?? "").trim();
    if (!who) return done("err", "Enter the player's username or phone.");
    const digits = who.replace(/\D/g, "");
    const q = admin.from("profiles").select("id");
    const { data } = digits.length >= 9 && !/[a-z_]/i.test(who)
      ? await q.ilike("phone_number", `%${digits.slice(-9)}`).maybeSingle()
      : await q.ilike("username", who.replace(/[%_\\]/g, "\\$&")).maybeSingle();
    if (!data) return done("err", `No player found for "${who}".`);
    userId = data.id;
  }
  const { data: taken } = await admin.from("profiles").select("id, username").eq("referral_code", code).maybeSingle();
  if (taken && taken.id !== userId) return done("err", `Code ${code} already belongs to ${taken.username}.`);
  const { data: p, error } = await admin.from("profiles").update({ referral_code: code }).eq("id", userId).select("username").maybeSingle();
  if (error) return done("err", error.message.includes("referral_code") ? "Run the 0044 SQL in Supabase first." : error.message);
  if (!p) return done("err", "Player not found.");
  return done("msg", `${p.username} is now a salesperson with code ${code}.`);
}

/** Put a player in the Ethiopia ("ETB") or abroad ("USD") market. They then only see and join rounds and challenges of that market. */
export async function setPlayerMarket(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const market = formData.get("market") === "USD" ? "USD" : "ETB";
  const { data: p, error } = await createAdminClient().from("profiles").update({ market }).eq("id", userId).select("username").maybeSingle();
  if (error) return done("err", error.message.includes("market") ? "Run the 0077 SQL first (markets)." : error.message);
  return done("msg", `${p?.username ?? "Player"} is now in the ${market === "USD" ? "abroad (USD, crypto)" : "Ethiopia (birr)"} market.`);
}

/** Remove a salesperson's code: the link stops working and no new commission is paid. Past commission stays. */
export async function removeReferralCode(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const { data: p, error } = await createAdminClient().from("profiles").update({ referral_code: null }).eq("id", userId).select("username").maybeSingle();
  if (error) return done("err", error.message);
  return done("msg", `Referral code removed${p ? ` from ${p.username}` : ""}.`);
}

// ------------------------------------------------- withdrawal requests
export async function markWithdrawalPaid(formData: FormData) {
  const adminId = await requireAdmin();
  const id = Number(formData.get("requestId"));
  const note = String(formData.get("note") ?? "").trim() || null;
  const txid = String(formData.get("txid") ?? "").trim();
  // A USDT request is closed with the blockchain transaction id, a birr one with an optional note.
  const { error } = txid
    ? await createAdminClient().rpc("admin_mark_usdt_paid", { p_request_id: id, p_txid: txid, p_admin_id: adminId })
    : await createAdminClient().rpc("admin_mark_withdrawal_paid", { p_request_id: id, p_note: note, p_admin_id: adminId });
  if (error) return done("err", error.message);
  await pushNotifications();
  return done("msg", `Withdrawal #${id} marked as paid.`);
}

export async function rejectWithdrawal(formData: FormData) {
  const adminId = await requireAdmin();
  const id = Number(formData.get("requestId"));
  const note = String(formData.get("note") ?? "").trim() || "Rejected";
  const { error } = await createAdminClient().rpc("admin_reject_withdrawal", { p_request_id: id, p_note: note, p_admin_id: adminId });
  if (error) return done("err", error.message);
  await pushNotifications();
  return done("msg", `Withdrawal #${id} rejected and units refunded.`);
}

// ------------------------------------------------------ private leagues
export async function approveLeagueMember(formData: FormData) {
  const adminId = await requireAdmin();
  const leagueId = Number(formData.get("leagueId"));
  const userId = String(formData.get("userId") ?? "");
  const addUnits = formData.get("mode") === "add";
  const { error } = await createAdminClient().rpc("admin_approve_league_member", {
    p_league_id: leagueId,
    p_user_id: userId,
    p_add_units: addUnits,
    p_admin_id: adminId,
  });
  if (error) {
    return done("err", error.message.includes("insufficient") ? "Player doesn't have enough units — use “Received ETB: add & approve”." : error.message);
  }
  await pushNotifications([userId]);
  return done("msg", addUnits ? "Units added and player approved." : "Approved — entry fee taken from the player's wallet.");
}

export async function rejectLeagueMember(formData: FormData) {
  const adminId = await requireAdmin();
  const leagueId = Number(formData.get("leagueId"));
  const userId = String(formData.get("userId") ?? "");
  const { error } = await createAdminClient().rpc("admin_reject_league_member", {
    p_league_id: leagueId,
    p_user_id: userId,
    p_admin_id: adminId,
  });
  if (error) return done("err", error.message);
  await pushNotifications([userId]);
  return done("msg", "Request declined.");
}

export async function settleLeagueNow(formData: FormData) {
  const adminId = await requireAdmin();
  const r = await settleLeague(Number(formData.get("leagueId")), adminId);
  await pushNotifications();
  return done(r.ok ? "msg" : "err", r.message);
}

// ------------------------------------------------------------ player photos
/** Take down a player's profile picture (e.g. not suitable). */
export async function removePlayerPhoto(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("avatar_url").eq("id", userId).maybeSingle();
  await admin.from("profiles").update({ avatar_url: null }).eq("id", userId);
  const m = data?.avatar_url?.match(/\/storage\/v1\/object\/public\/avatars\/(.+)$/);
  if (m) await admin.storage.from("avatars").remove([decodeURIComponent(m[1])]);
  return done("msg", "Photo removed.");
}

/** Turn automatic settling on or off for a round. */
export async function setAutoSettle(formData: FormData) {
  await requireAdmin();
  const roundId = Number(formData.get("roundId"));
  const on = formData.get("on") === "1";
  const { error } = await createAdminClient().from("rounds").update({ auto_settle: on }).eq("id", roundId);
  if (error) return done("err", error.message);
  return done("msg", on ? "This round will settle by itself when its last match ends." : "Automatic settling turned off. Settle it with the button.");
}

// ------------------------------------------------------------ password reset
/** Send the player a 6-digit reset code on their Telegram (or SMS). */
export async function sendPlayerResetLink(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const r = await deliverResetCode(userId, null);
  return done(
    r.via ? "msg" : "err",
    r.via
      ? `Reset code sent by ${r.via === "telegram" ? "Telegram" : "SMS"}. The player enters it at Log in → Forgot password? (valid 10 minutes).`
      : `Could not send the code (${r.error}). Use “Create a code for the player” and tell it to them yourself.`,
  );
}

/** For a player who can't get Telegram: create a code to tell them (after checking it's really them). */
export async function showPlayerResetLink(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const { code, id } = await createResetCode(userId, "admin", null);
  await createAdminClient().from("password_resets").update({ delivered: "shown_to_admin" }).eq("id", id);
  return done("msg", `Reset code ${code} (valid 10 minutes, one use). Only tell it to the player after checking it's really them. They enter it at Log in → Forgot password?, with their phone number.`);
}

// ------------------------------------------------------------ facebook page
/** Admin → Site: check the Facebook Page token. Posts nothing. */
export async function testFacebookPage() {
  await requireAdmin();
  const res = await checkFacebookPage();
  return done(res.ok ? "msg" : "err", res.message);
}

/** Admin → Site: send the three versions of the "add Units" reminder to the ADMIN's own Telegram only. Nobody else gets it. */
export async function testDepositReminder() {
  const adminId = await requireAdmin();
  const { data: me } = await createAdminClient().from("profiles").select("telegram_user_id").eq("id", adminId).maybeSingle();
  const chatId = Number((me as { telegram_user_id?: number | string | null } | null)?.telegram_user_id);
  if (!chatId) return done("err", "Your admin account has no Telegram linked. Open the bot, tap Start, and link this account first.");
  const ok = await sendDepositNudgeTest(chatId);
  return ok
    ? done("msg", "Test sent: 3 messages (English, Amharic, abroad) to your own Telegram. Nobody else got anything.")
    : done("err", "Telegram did not accept the test. Check TELEGRAM_BOT_TOKEN and that you have not blocked the bot.");
}

/** Admin → Site: send the reminder now to every player who is verified, linked and has never deposited (same rules as the weekly job). */
export async function sendDepositRemindersNow(formData: FormData) {
  await requireAdmin();
  if (formData.get("confirm") !== "on") return done("err", "Tick the box first: you must have seen the test messages on your Telegram.");
  if (!isNudgeHour(Date.now())) return done("err", "Reminders are only sent between 09:00 and 20:00 in Addis. Try again in the daytime.");
  let claimed = 0;
  let sent = 0;
  for (let i = 0; i < 4; i++) { // up to 200 players per press; press again if more are left
    const r = await runDepositNudges(50);
    claimed += r.claimed;
    sent += r.sent;
    if (r.claimed < 50) break;
  }
  const left = await dueDepositNudgeCount();
  return done("msg", `Reminder sent to ${sent} players (${claimed} picked${claimed > sent ? `, ${claimed - sent} could not be reached` : ""}). Still waiting: ${left}.`);
}

/** Admin → Site: publish ONE real, money-free post to the Facebook Page only (no Telegram). */
export async function testFacebookPost() {
  await requireAdmin();
  const res = await postToFacebookPage(
    [
      "⚽ Gebeta Soccer is live!",
      "Predict football scores with friends and play the classic Ethiopian Gebeta game.",
      "18+ only. Play responsibly.",
    ].join("\n\n"),
    SITE_URL,
  );
  if (res.ok) return done("msg", "Posted to the Facebook Page. Open the Page to see it.");
  return done("err", res.description ?? "Facebook is not configured.");
}

// ------------------------------------------------------------ telegram channel
/** Admin → Site: send a short test message to the public channel, show Telegram's exact answer. */
export async function testChannelPost() {
  await requireAdmin();
  const channel = telegramChannel();
  if (!process.env.TELEGRAM_BOT_TOKEN) return done("err", "TELEGRAM_BOT_TOKEN is not set in Vercel.");
  const res = await sendChannelMessage("✅ ከገበታሶከር የሙከራ መልዕክት። ቦቱ ወደዚህ ቻናል መለጠፍ ይችላል።", {
    reply_markup: { inline_keyboard: [buttonRow({ siteUrl: SITE_URL, label: "▶️ ይጫወቱ", path: "/dashboard", botUsername: TELEGRAM_BOT_USERNAME, miniAppName: telegramMiniApp() })] },
    disable_web_page_preview: true,
    facebook: false, // a test message is for Telegram only
  });
  if (res.ok && res.loginRefused) {
    return done("err", `Posted to ${channel}, but Telegram refused the sign-in button: ${res.loginRefused}. In @BotFather send /setdomain, choose the bot and enter ${new URL(SITE_URL).host}.`);
  }
  if (res.ok) return done("msg", `Test message posted to ${channel}, with the sign-in button.`);
  const why = res.description ?? "unknown error";
  const hint = /chat not found/i.test(why)
    ? " (wrong channel username, or the bot is not an admin of the channel)"
    : /not enough rights|need administrator rights|forbidden/i.test(why)
      ? " (make the bot an admin of the channel with \"Post Messages\")"
      : "";
  return done("err", `Telegram said: ${why}${hint}. Channel: ${channel}`);
}

// ------------------------------------------------- collectors (bulk deposits)
/** Approve a collector's batch once the money has arrived. `received` (ETB) must equal the batch total. */
export async function approveBatch(formData: FormData) {
  const adminId = await requireAdmin();
  const id = Number(formData.get("batchId"));
  if (!Number.isFinite(id)) return done("err", "Batch not found.");
  // One click: the amount to receive is the batch total, worked out here from the batch itself.
  const admin = createAdminClient();
  const { data: pend } = await admin.from("deposit_batch_lines").select("units").eq("batch_id", id).eq("status", "pending");
  const totalUnits = ((pend ?? []) as { units: number }[]).reduce((sum, l) => sum + Number(l.units), 0);
  if (totalUnits <= 0) return done("err", "This batch has nothing to approve.");
  const { data, error } = await admin.rpc("admin_approve_batch", {
    p_batch_id: id,
    p_received_units: Math.round(totalUnits * 100) / 100,
    p_admin_id: adminId,
    p_reject_line_ids: null,
  });
  if (error) return done("err", error.message.includes("does not match") ? "The amount you typed does not match the lines you are crediting. Nothing was credited." : error.message);
  // Tell each credited player what the deposit means: locked until 1.8x played and 7 days, early exit with a fee.
  try {
    const { data: holds } = await admin.from("agent_deposit_holds").select("user_id, units, required_stakes, unlock_at").eq("batch_id", id);
    const rows = ((holds ?? []) as { user_id: string; units: number; required_stakes: number; unlock_at: string }[]).map((h) => ({
      user_id: h.user_id,
      kind: "deposit",
      title: "💰 Agent deposit added",
      body: `+${Number(h.units)} Units (${Math.round(Number(h.units) * ETB_PER_UNIT).toLocaleString("en-US")} ETB) were added by your agent. They can be played right away. To withdraw them, play ${Number(h.required_stakes)} Units of games and wait until ${new Date(h.unlock_at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}. Before that you can withdraw early with a 6% fee.`,
      link: "/wallet",
    }));
    if (rows.length) await admin.from("notifications").insert(rows);
  } catch (e) {
    console.error("agent deposit notify:", (e as Error).message); // the batch itself is already approved
  }
  const r = data as { credited: number; skipped: number; commission_units: number };
  // Tell the sales person too (in the app and on the Telegram bot).
  try {
    const { data: b } = await admin.from("deposit_batches").select("collector_id").eq("id", id).maybeSingle();
    const comm = Number(r.commission_units);
    const heldUnits = comm - Math.floor(comm * 0.25 * 100) / 100;
    const nowEtb = Math.round((comm - heldUnits) * ETB_PER_UNIT).toLocaleString("en-US");
    const laterEtb = Math.round(heldUnits * ETB_PER_UNIT).toLocaleString("en-US");
    if (b?.collector_id) {
      await admin.from("notifications").insert({
        user_id: b.collector_id,
        kind: "commission",
        title: r.skipped > 0 ? `⚠️ Batch #${id} partly approved` : `✅ Batch #${id} approved`,
        body: `${r.credited} player${r.credited === 1 ? "" : "s"} credited${r.skipped > 0 ? `, ${r.skipped} not credited` : ""}. Your commission: ${nowEtb} ETB is in your wallet now, ${laterEtb} ETB more comes as your players play.${r.skipped > 0 ? " Open the batch to see why, and settle it with the admin." : ""}`,
        link: "/sales/collect",
      });
    }
  } catch (e) {
    console.error("collector approve notify:", (e as Error).message);
  }
  await pushNotifications();
  return done("msg", `Batch #${id} approved: ${r.credited} players credited${r.skipped ? `, ${r.skipped} skipped (see the batch)` : ""}. Collector commission ${Math.round(Number(r.commission_units) * ETB_PER_UNIT).toLocaleString("en-US")} ETB.`);
}

export async function rejectBatch(formData: FormData) {
  const adminId = await requireAdmin();
  const id = Number(formData.get("batchId"));
  const admin = createAdminClient();
  const note = String(formData.get("note") ?? "").trim();
  const { error } = await admin.rpc("admin_reject_batch", { p_batch_id: id, p_note: note, p_admin_id: adminId });
  if (error) return done("err", error.message);
  // Tell the sales person (in the app and on the Telegram bot): nobody was credited.
  try {
    const { data: b } = await admin.from("deposit_batches").select("collector_id").eq("id", id).maybeSingle();
    if (b?.collector_id) {
      await admin.from("notifications").insert({
        user_id: b.collector_id,
        kind: "deposit",
        title: `❌ Batch #${id} was not approved`,
        body: `The admin did not receive the money, so nobody was credited.${note ? ` Reason: ${note.replace(/[.!?\s]+$/, "")}.` : ""} Check your payment and send the batch again.`,
        link: "/sales/collect",
      });
    }
  } catch (e) {
    console.error("collector reject notify:", (e as Error).message);
  }
  await pushNotifications();
  return done("msg", `Batch #${id} rejected. Nobody was credited.`);
}

/** Make a sales person by phone number, also for someone with no account yet: they become a collector when they register and confirm that number. */
export async function inviteCollector(formData: FormData) {
  const adminId = await requireAdmin();
  const phone = normalizeEthiopianPhone(String(formData.get("phone") ?? ""));
  const pct = Number(formData.get("rate"));
  if (!phone) return done("err", "Enter a valid Ethiopian phone number, for example 0911 223 344.");
  if (!Number.isFinite(pct) || pct < 0 || pct > 20) return done("err", "Commission must be between 0 and 20 (percent).");
  const { data, error } = await createAdminClient().rpc("admin_invite_collector", { p_phone: phone, p_rate: pct / 100, p_admin_id: adminId });
  if (error) return done("err", error.message.includes("admin_invite_collector") ? "Run the 0085 SQL first." : error.message);
  return done("msg", data === "now"
    ? `${phone} already has a confirmed account: it is a collector at ${pct}% now.`
    : `${phone} is invited as a collector at ${pct}%. When they register with this number and confirm it on Telegram, the Collect deposits page opens for them.`);
}

export async function removeCollectorInvite(formData: FormData) {
  await requireAdmin();
  const id = Number(formData.get("inviteId"));
  if (!Number.isFinite(id)) return done("err", "Invite not found.");
  await createAdminClient().from("collector_invites").delete().eq("id", id).is("used_at", null);
  return done("msg", "Invite removed.");
}

/** Make a player a collector (rate like 5 = 5%) or remove the role (blank). */
export async function setCollectorRate(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const raw = String(formData.get("rate") ?? "").trim();
  const rate = raw === "" ? null : Number(raw) / 100;
  if (rate !== null && (!Number.isFinite(rate) || rate < 0 || rate > 0.2)) return done("err", "Commission must be between 0 and 20 (percent).");
  const { data: p, error } = await createAdminClient().from("profiles").update({ collector_rate: rate }).eq("id", userId).select("username").maybeSingle();
  if (error) return done("err", error.message.includes("collector_rate") ? "Run the 0078 SQL first (collectors)." : error.message);
  return done("msg", rate === null ? `${p?.username ?? "Player"} is no longer a collector.` : `${p?.username ?? "Player"} is a collector at ${(rate * 100).toFixed(rate * 100 % 1 ? 1 : 0)}%.`);
}

/** Approve or refuse someone who applied to become a sales person. Approving sets the commission rate (percent). */
export async function decideCollectorApplication(formData: FormData) {
  const adminId = await requireAdmin();
  const id = Number(formData.get("applicationId"));
  const approve = String(formData.get("decision") ?? "") === "approve";
  const pct = Number(formData.get("rate"));
  if (!Number.isFinite(id)) return done("err", "Application not found.");
  if (approve && (!Number.isFinite(pct) || pct < 0 || pct > 20)) return done("err", "Commission must be between 0 and 20 (percent).");
  const admin = createAdminClient();
  const { data: userId, error } = await admin.rpc("admin_decide_collector_application", { p_id: id, p_approve: approve, p_rate: approve ? pct / 100 : null, p_admin_id: adminId });
  if (error) return done("err", error.message.includes("admin_decide_collector_application") ? "Run the 0095 SQL first." : error.message);
  try {
    await admin.from("notifications").insert({
      user_id: String(userId),
      kind: "commission",
      title: approve ? "🤝 You are now a sales person" : "Sales person application",
      body: approve
        ? `The admin approved you at ${pct}% commission. Open the bot and send /deposit, then choose "For another player", or use Collect deposits on the website.`
        : "The admin did not approve your application this time. You can message our support on Telegram if you have questions.",
      link: "/sales/collect",
    });
    await pushNotifications();
  } catch (e) {
    console.error("application notify:", (e as Error).message);
  }
  revalidatePath("/admin/batches");
  return done("msg", approve ? `Approved at ${pct}%. They can now collect deposits.` : "Application refused.");
}
