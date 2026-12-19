import { test } from "node:test";
import assert from "node:assert/strict";
import { translateNotification } from "../lib/i18n/notifications";
import { BOT_TEXT } from "../lib/i18n/bot";

const ETHIOPIC = /[ሀ-፿]/;
const AMOUNT = "5 Units (1,000 ETB)";

/** Every title and body the database and the app write, with sample values (see supabase/migrations). */
const MESSAGES: [string, string][] = [
  ["⏰ Round closes soon", "“Weekend” closes Sat 05 Dec 18:00 EAT. Lock your scores before then."],
  ["⏰ Round closes soon", "“Weekend” closes in about 3 hours (Sat 05 Dec 18:00 EAT). Place your bet before then."],
  ["⚽ Today's games", "3 games in the next 24 hours, starting with Arsenal v Chelsea at 18:30. Make your picks."],
  ["⚽ Today's games", "33 games in the next 24 hours, the big one: Arsenal v Chelsea at 18:30. Make your picks."],
  ["🔴 Matches are live", "“Weekend” has started. Your points appear as the matches are played."],
  ["💰 Deposit received", `+${AMOUNT} added to your wallet. Balance: 12 Units.`],
  ["🏆 You won!", `+${AMOUNT} from Weekend · 6 Dec (Slip #2). Congratulations! Balance: 12 Units.`],
  ["🏆 You won!", `+${AMOUNT} from Chess game CH-AB12. Congratulations! Balance: 12.5 Units.`],
  ["🤝 Sales commission", `+${AMOUNT} from a player you invited (Round entry · abel). Thank you! Balance: 12 Units.`],
  ["❌ Withdrawal #4 not sent", `+${AMOUNT} returned to your wallet. Balance: 12 Units.`],
  ["❌ Withdrawal #5 not sent", `Reason: Rejected. +${AMOUNT} returned to your wallet. Balance: 12 Units.`],
  ["❌ Withdrawal #6 not sent", `Reason: ገንዘቡ አልደረሰም. +${AMOUNT} returned to your wallet. Balance: 12 Units.`],
  ["💰 Agent deposit added", `+${AMOUNT} were added by your agent. They can be played right away. To withdraw them, play 9 Units of games and wait until 18 Dec 2026. Before that you can withdraw early with a 6% fee.`],
  ["✅ Batch #5 approved", "1 player credited. Your commission: 10 ETB is in your wallet now, 30 ETB more comes as your players play."],
  ["❌ Batch #6 was not approved", "The admin did not receive the money, so nobody was credited. Reason: ገንዘቡ አልደረሰም. Check your payment and send the batch again."],
  ["⚠️ Batch #8 partly approved", "1 player credited, 1 not credited. Your commission: 10 ETB is in your wallet now, 30 ETB more comes as your players play. Open the batch to see why, and settle it with the admin."],
  ["❌ Batch #7 was not approved", "The admin did not receive the money, so nobody was credited. Check your payment and send the batch again."],
  ["↩️ Stake refunded · challenge “Derby”", `Nobody else joined, so your stake was refunded in full: +${AMOUNT}. Balance: 12 Units.`],
  ["↩️ Units returned", `+${AMOUNT} back in your wallet: Dama game DM-1234 nobody joined. Balance: 12 Units.`],
  ["➕ Units added", `+${AMOUNT}: Manual Telegram Adjustment. Balance: 12 Units.`],
  ["➖ Units deducted", `−${AMOUNT}: Correction by admin. Balance: 12 Units.`],
  ["♞ Stake locked: Chess game CH-1", `${AMOUNT} stake locked. Win the game to take your stake back + 90% of your opponent's stake. Balance: 3 Units.`],
  ["🛡️ You're in: Survivor pool SV-1", `${AMOUNT} stake locked. Pick one team to win each match day: if it doesn't win, you're out. The last one standing wins the pot. Balance: 3 Units.`],
  ["🧠 You're in: Quiz Royale QR-1", `${AMOUNT} stake locked. The creator starts the game when enough players have joined. Balance: 3 Units.`],
  ["🤝 You're in: challenge “Derby”", `${AMOUNT} stake locked. Everyone can see your scores and they are final. Balance: 3 Units.`],
  ["🎟️ Slip #1 placed · Weekend", `1 Unit (200 ETB) paid. You can edit your picks until the first kickoff. Good luck! Balance: 3 Units.`],
  ["⚽ You joined league “Office”", `${AMOUNT} paid. You can edit your picks until the first kickoff. Good luck! Balance: 3 Units.`],
  ["⏳ Withdrawal requested", `${AMOUNT} is on hold for you. We'll send it to your Telebirr soon. Balance: 3 Units.`],
  ["⏳ Withdrawal requested", "5 Units (1,000 ETB) are on hold and will be sent to Telebirr +251911000000. You'll get a message when it's paid."],
  ["✅ Withdrawal sent", "1,000 ETB has been sent to +251911000000."],
  ["🎁 abel sent you 1,000 ETB", "It is in your wallet now. Play with it first, then it can be withdrawn."],
  ["✅ You sent 1,000 ETB to sara", "It left your wallet. A transfer cannot be undone."],
  ["📱 Phone confirmed", "Welcome to GebetaSoccer! Top up your wallet on Telegram and join this week's round."],
  ["📱 Phone confirmed", "Welcome to GebetaSoccer! Add Units with crypto on the Wallet page and join this week's round."],
  ["❌ League request declined", "Your request to join “Office” was not approved. Message the admin on Telegram if this is a mistake."],
  ["📊 Office: final table", "You finished #3 of 5 with 12.5 points."],
  ["📊 Office: final table", "You finished #3 of 5 with 12 points. Nobody scored more than 20 match points, so the league pot goes to the house."],
  ["📊 Office: final table", "You were the only player, with 12 points."],
  ["📊 Challenge “Derby” finished", "You finished #2 of 4 with 6.5 points. Better luck next time!"],
  ["👥 abel joined “Derby”", "3 players · pot 15 Units (3,000 ETB)."],
  ["⭐ Premium renewed", "Your Gebeta Premium was renewed until 05 Jan 2027. You can turn off auto-renew on the Premium page."],
  ["Premium ended", "We could not renew Gebeta Premium (not enough Units in your wallet). Top up and renew on the Premium page any time."],
  ["🤝 abel challenged you", "“Derby” · 3 matches · stake 1,000 ETB. The winner gets their stake back + 90% of the other stakes. Join before Sat 05 Dec 18:00 EAT. Tap to see it and join."],
  ["🤝 A friend challenged you", "“Derby” · 1 match · stake 200 ETB. The winner gets their stake back + 70% of the other stakes. Join before Sat 05 Dec 18:00 EAT. Tap to see it and join."],
  ["👥 abel joined your Quiz Royale", "3 of 10 players · pot 15 Units."],
  ["🧠 Quiz Royale is starting!", "Open the room now: question 1 starts in a few seconds."],
  ["📊 Quiz Royale finished", "You finished #2 of 4 with 640 points. Better luck next time!"],
  ["👥 abel joined your Survivor pool", "3 players · pot 15 Units."],
  ["🛡️ Survivor pool started!", "Pick one team to win before Sat 05 Dec 18:00 EAT. If it doesn't win, you're out."],
  ["📊 Survivor pool finished", "The pool is over. abel, sara won. Better luck next time!"],
  ["💀 Survivor: you're out", "Arsenal FC drew. Thanks for playing!"],
  ["💀 Survivor: you're out", "Your pick did not win. Thanks for playing!"],
  ["📅 Survivor: day 2 is open", "You survived! Pick a new team to win before Sat 05 Dec 18:00 EAT. 4 players are left."],
  ["🎲 abel joined your Gebeta game", "The game has started: open it now, moves take 60 seconds."],
  ["♟️ abel joined your Dama game", "The game has started: open it now, moves take 60 seconds."],
  ["♞ abel joined your Chess game", "The game has started: open it now, moves take 2 minutes."],
  ["🤖 The House Bot joined your Chess game", "Nobody else joined, so the House Bot (a computer) is your opponent. Open the game now."],
  ["🤝 Gebeta: a draw", "Equal seeds: both stakes are back in your wallets."],
  ["🤝 Dama: a draw", "Nobody could break through: both stakes are back in your wallets."],
  ["🤝 Chess: a draw", "Both stakes are back in your wallets."],
  ["🎲 Gebeta: you lost", "Your opponent had more seeds. Rematch?"],
  ["♟️ Dama: you lost", "You resigned. Rematch?"],
  ["♞ Chess: you lost", "Checkmate. Rematch?"],
  ["👋 New friend joined with your link", "abel signed up with your invite link. You earn when your friends win a round or a challenge."],
  ["🎯 abel placed a bet", "A game · stake 5 Units. You earn if they win."],
  ["🔑 Password changed", "Your GebetaSoccer password was just changed with a Telegram code. If this wasn't you, contact support on Telegram right away."],
];

/** Words that may stay in Latin letters: names, codes, dates and brands from the sample values. */
const KEEP = /abel|sara|Derby|Office|Weekend|Arsenal FC|Arsenal|Chelsea|Chess|CH-AB12|CH-1|DM-1234|SV-1|QR-1|Round entry|Manual Telegram Adjustment|Correction by admin|Telegram|GebetaSoccer|Sat \d\d Dec|\d\d Jan \d{4}|Dec|EAT/g;

test("every notification the app and database write is fully in Amharic", () => {
  for (const [title, body] of MESSAGES) {
    const out = translateNotification(title, body, "am");
    assert.notEqual(out.title, title, `title not translated: ${title}`);
    assert.notEqual(out.body, body, `body not translated: ${body}`);
    const left = `${out.title} ${out.body}`.replace(KEEP, "").match(/[A-Za-z]{2,}/g);
    assert.equal(left, null, `English left in: ${out.title} / ${out.body}`);
    assert.match(out.body!, ETHIOPIC);
  }
});

test("translated notifications keep the amounts, balance, names and phone numbers", () => {
  const won = translateNotification("🏆 You won!", `+${AMOUNT} from Weekend (Slip #2). Congratulations! Balance: 12.5 Units.`, "am").body!;
  for (const part of ["5 ዩኒት", "1,000 ብር", "Weekend", "#2", "12.5 ዩኒት"]) assert.ok(won.includes(part), part);
  const sent = translateNotification("✅ Withdrawal sent", "1,000 ETB has been sent to +251911000000 — ref TX9.", "am").body!;
  for (const part of ["1,000 ብር", "+251911000000", "ref TX9"]) assert.ok(sent.includes(part), part);
});

test("English readers and unknown messages are left exactly as written", () => {
  assert.deepEqual(translateNotification("💰 Deposit received", "+1 Unit (200 ETB) added to your wallet.", "en"), { title: "💰 Deposit received", body: "+1 Unit (200 ETB) added to your wallet." });
  assert.deepEqual(translateNotification("💸 Withdrawal request", "abel wants 5 Units.", "am"), { title: "💸 Withdrawal request", body: "abel wants 5 Units." });
  // A support reply is the admin's own words, even when it looks like a template.
  const reply = translateNotification("💬 Reply from GebetaSoccer support", "Both stakes are back in your wallets.", "am");
  assert.match(reply.title, ETHIOPIC);
  assert.equal(reply.body, "Both stakes are back in your wallets.");
});

test("the bot says everything in both languages", () => {
  assert.deepEqual(Object.keys(BOT_TEXT.am).sort(), Object.keys(BOT_TEXT.en).sort());
  for (const [key, value] of Object.entries(BOT_TEXT.am)) {
    const text = typeof value === "function" ? (value as (...a: unknown[]) => string)("X", "Y", 5) : value;
    assert.match(text, ETHIOPIC, key);
  }
});

test("the unlock date in an agent-deposit message is in Amharic words", () => {
  const out = translateNotification("💰 Agent deposit added", "+5 Units (1,000 ETB) were added by your agent. They can be played right away. To withdraw them, play 9 Units of games and wait until 18 Dec 2026. Before that you can withdraw early with a 6% fee.", "am").body!;
  assert.ok(out.includes("ዲሴም 18 2026"), out);
  assert.ok(!out.includes("Dec"), out);
});
