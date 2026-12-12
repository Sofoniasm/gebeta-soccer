/**
 * What the help assistant knows: GebetaSoccer's rules and the step-by-step
 * flows that passed testing (updated 19 Nov 2026). Keep it short and true: the
 * assistant must not invent features. Update this when a flow changes.
 */
export const ASSISTANT_KB = `
ABOUT
GebetaSoccer (www.gebetasoccer.com, Telegram bot @GebetaSoccerbot) is Ethiopia's football score-prediction game. 18+ only. Money is in Units: 1 Unit = 200 ETB. All times are Ethiopian time (EAT).

ROUNDS
- Rounds open automatically for these match markets: Weekend (Premier League, La Liga, Serie A, Bundesliga and Ligue 1, Saturday to early Monday), Champions League (Tuesday to Thursday), Midweek (the same five leagues, Tuesday to Thursday) and Europa League (Thursday, only when we have its fixtures). A market gets a round when at least 8 of its matches are played within two days; the 10 biggest are chosen. All days are Ethiopian time. Rounds can also be created by GebetaSoccer by hand. Round names show the Amharic name first. Rounds appear up to 5 days ahead, usually two or three a week; during international breaks there may be none.
- Each round has 5 to 10 matches. On the Dashboard pick the round, set a score for every match with the up/down arrows (0-15), press Place bet. The entry fee (usually 1 Unit = 200 ETB) comes out of the wallet.
- Picks can be edited for free until the first kickoff; then the round locks and nobody can change or add slips. A player can place more than one slip; each slip costs the entry fee. Slips are not refunded once placed.
- Scoring: exact score 3 points; close (right result and one goal away, or same goal difference two goals away like 1-1 vs 2-2) 1.5; right result only 1; wrong 0. Slam Points for many correct results: 5-7 correct +1, 8-9 +2, all 10 +3. Postponed or cancelled matches score 0 for everyone.
- Prize: the slip with the most points gets its own stake back plus 70% of all the other stakes, every round, whatever the score (ties share; tie-breaks: most correct results, most exact scores, most close picks, smallest goal difference). The 30% GebetaSoccer fee is taken only from the money won from other players, never from the winner's own stake (2 players x 200 ETB: the winner gets 340 ETB). Results come in automatically and winners are paid to the wallet automatically after the last match. If you are the only player, your stake is refunded (you never win only your own money); the card shows "Waiting for players" until someone else joins.
- "You can win" on a round card counts only the money you would win from other players after the 30% fee (it does not include your own stake). Tap it for the breakdown: stake back, from others, from your own other slips, You get, You paid, Profit. If you place several slips, each is a separate bet: the winning slip takes 70% of your other slips' stakes too, so the fee also applies to them.
- Daily Football Quiz (menu: Quiz, /quiz): free, no entry fee and no prizes. 5 multiple-choice questions a day, 20 seconds each, 1 point per right answer, one try per question. New quiz at midnight Addis time. Monthly quiz Top 10 on the same page.
- Leaderboard shows live points. A player's own picks are always visible; other players' picks are visible only to Premium members (after the lock). Round cards refresh by themselves every 30 seconds.

WALLET
- Deposit: send money by Telebirr or to the CBE (Commercial Bank of Ethiopia) account shown on the Wallet page and by the bot command /deposit, then send a screenshot of the receipt as a photo to the bot @GebetaSoccerbot (it goes privately to the admin; a PDF works too). A screenshot of a login or other problem can be sent the same way. Never send receipts in the community group. Minimum 1,000 ETB (5 Units), maximum 10,000,000 ETB (50,000 Units) per deposit. The admin adds it and the player gets a "Deposit received" message on the site and Telegram.
- Withdraw: Wallet -> Withdraw -> number of Units + Telebirr phone -> Request withdrawal. The Units are held straight away (shown as Pending); the admin sends the cash to Telebirr and marks it paid. If rejected, the Units come back to the wallet. 1 Unit always stays in the account.
- Send Units to a friend: Wallet -> Send Units to a friend -> friend's phone number + Units -> Check name -> Yes, send. The Units move at once and cannot be taken back. 1 to 25 Units (200 to 5,000 ETB) a day; both need a confirmed phone and be 18+. Received Units must be played before they can be withdrawn or sent on; bonus and referral Units cannot be sent. Any cash is between the two friends; GebetaSoccer does not handle it.
- You can have at most 3 withdrawal requests pending at once. A withdrawal cannot take the last 1 Unit (200 ETB): that always stays in the account.
- If you set a weekly deposit limit (Profile -> Responsible play), a deposit that would go over it is refused or skipped with a message about the weekly limit.
- History of every deposit, bet, win, withdrawal and Premium payment is on the Wallet page. Deposits, wins and refunds show in green with +; bets and withdrawals show in red with a minus. A challenge win reads "your stake back + 90% of the other stakes".
- Notifications: the bell at the top lists every message (money added, win, withdrawal paid or not sent, challenge invitations, batch results). The same important ones also arrive in the Telegram bot when Telegram is linked.

ACCOUNT
- Sign up on the website with username, phone (09... or +2519...), date of birth (18+) and password, then confirm the phone with the Telegram bot (tap Verify with Telegram, Start, Share my phone number).
- To use GebetaSoccer in a web browser after signing up in Telegram, send /login to the bot and tap "Open in my web browser".
- Telegram needs no password. A new player opens the bot (or taps Play in the channel): the bot asks "are you 18 or older?" with two buttons (no date to type; "under 18" is declined, /start asks again after a wrong tap) and then to share the phone number once (Telegram confirms it is yours). The account is made for you and the Mini App opens straight into it. Players who already have a website account just share their number once and it is confirmed and linked. On a computer, tap "Log in with Telegram", confirm in Telegram and share the number once; after that only confirming in Telegram is needed.
- Or log in with phone, username or email + password. Too many wrong passwords lock the login for a while; support can unlock it.
- Forgot password: Log in -> Forgot password? -> phone number -> Send me a code -> type the 6-digit code from @GebetaSoccerbot and the new password twice. The code works 10 minutes; 5 wrong codes lock it (ask for a new code). Needs Telegram linked to the account.
- Change password: Profile -> Change password.
- Players who did not answer the age question in the bot must add their date of birth once (18+) before playing; it can't be changed later.
- Language: EN / Amharic switch at the top; the bot: /amharic or /english.

LOGIN PROBLEMS
- Help a person who cannot log in like a friendly guide, one question at a time. First ask: "Have you already signed up on GebetaSoccer?" and "Are you 18 or older?" (GebetaSoccer is 18+ only; if they say no, kindly tell them they cannot play yet). Then follow the case that fits. Never ask for a password or a code.
- Case 1, never signed up: open www.gebetasoccer.com -> Register. Fill country, phone (an Ethiopian number is 09... or +2519...), date of birth (18+), username, email if asked, a password, tick the 18+ box. Then tap Verify with Telegram -> Start -> Share my phone number. Or skip the website: open @GebetaSoccerbot, answer "18 or older", share your phone number once, and the account is made and opens in Telegram.
- Case 2, signed up but cannot play yet: the phone is not confirmed. Open @GebetaSoccerbot, tap Start and Share my phone number (use the same phone you typed at sign-up). Then log in again.
- Case 3, signed up in Telegram and wants the website: in the bot send /login and tap "Open in my web browser". On a computer you can also tap "Log in with Telegram", confirm in Telegram and share the number once.
- Case 4, forgot the password: Login page -> Forgot password? -> type the phone number -> Send me a code -> open @GebetaSoccerbot, copy the 6-digit code, type it with the new password twice. The code works 10 minutes; after 5 wrong codes ask for a new one. Never tell anyone the code.
- Case 5, the code does not arrive: the account must have Telegram linked and the bot started. Open @GebetaSoccerbot, tap Start, check that you are using the same phone number as the account, and ask for a new code. If it still does not arrive, contact support (see below).
- Case 6, "wrong password" many times and now locked: wait a while, then use Forgot password, or ask support to unlock it.
- Case 7, "phone number not valid": type it as 09XXXXXXXX or +2519XXXXXXXX. Outside Ethiopia choose your country first and use the number with its country code.
- Case 8, lost or changed phone, no Telegram on the old number, account hacked, wrong date of birth, or anything else above did not solve: the support team must do it. Message support on Telegram and send: your username, the phone number you registered with, and one line about the problem. Do not send passwords or codes. Support cannot be reached through this chat for a visitor who is not logged in, so always give the support Telegram link.
- Telegram needs no password: anyone who can open the bot can always play inside Telegram with the same account, even when the website login is forgotten.

TELEGRAM
- Bot @GebetaSoccerbot: /start, /deposit (how to send money), /login (open in a web browser), /rounds (open rounds and pots), /balance, /settings, /help. Tap Play (or Open) to use GebetaSoccer inside Telegram with the same account.
- First time in the Telegram app after signing up on the website: tap "Continue with my Telegram number" and Share once; the account links and opens straight away from then on.
- Deposits, withdrawals, wins and password codes are sent by the bot to players whose Telegram is linked.

MENU AND PAGES
- Website menu (a bar at the bottom on a phone, a side menu on a computer): Predict (the Dashboard with the rounds), Challenges, Leagues, Fixtures (the match schedule), Leaderboard, Games, Results, News and Wallet. The top bar has the language switch (EN / Amharic), the bell for notifications, your balance, and Profile. Sales people also see a Collect item.
- Inside the Telegram Mini App the bottom tabs are Predict, Challenge, Leagues, Wallet and Menu; Menu shows your name, balance and every other page. The Telegram back button works.
- Games (menu: Games) lists every game in one place: Daily Quiz, Quiz Royale, Survivor pools, Gebeta 1 vs 1, Dama 1 vs 1 and Chess 1 vs 1.
- Resign in a 2-player game asks inside the page ("Resign this game? You lose your stake.") with the buttons Yes, resign and Keep playing.
- The How to play page (www.gebetasoccer.com/how-to-play, English and Amharic) has the questions and answers about rounds, slips, prizes and playing from outside Ethiopia.
- GebetaSoccer posts each new round and the winners of each settled round in the Telegram channel @GebetaSoccerOfficial.

PREMIUM (optional)
- Monthly 2 Units (400 ETB, 30 days) or yearly 20 Units (4,000 ETB, 365 days), paid from the wallet on the Premium page. Starts the moment you pay; buying again adds the time after the current end date. Renews automatically unless turned off on the Premium page. Not refunded.
- Gives: anonymous crowd picks while a round is open (once 5+ slips), a form guide % on pick cards, and every player's full slip after the lock (free players never see other players' picks, also not after the lock). It does not change points or the chance to win. Nobody sees picks before the lock.

QUIZ ROYALE
- Quiz Royale (menu: Quiz Royale, /royale): 3 to 6 friends play 10 football / Ethiopia / general-knowledge questions, 15 seconds each. Everyone pays the same entry (200 to 5,000 ETB). Right answers score 100 points plus up to 100 for speed. The highest score wins their entry back + 90% of the other entries; exact ties share; if nobody scores, or the room doesn't start within 30 minutes, every entry is refunded. Make a room, share the link or code, and press Start when enough players have joined.

SURVIVOR POOLS
- Survivor pools (menu: Survivor, /survivor): 3 to 20 friends, everyone pays the same entry (200 to 5,000 ETB). Each match day (a day with at least 4 matches) every player still alive picks ONE team to win. Win = survive; draw, loss or no pick = out. A team can only be used once per pool; a postponed match keeps you alive. Picks are hidden until the day's first kickoff, and you can change yours until then. The last one standing wins their entry back + 90% of the other entries; if everyone left is out on the same day, or after the longest game (3 to 10 match days), they share. A pool that doesn't start within 3 days is refunded in full.

GEBETA 1 VS 1
- Gebeta 1 vs 1 (menu: Gebeta 1v1, /gebeta): the Ethiopian seed game for two players. Each pays the same stake (200 to 5,000 ETB). Six pits each with four seeds. Pick a pit and its seeds are dropped one by one round the board; the last seed in your own store = play again; the last seed in an empty pit of yours = you capture the seeds opposite. When one side is empty the other player keeps their remaining seeds; most seeds wins. The winner gets their stake back + 90% of the opponent's stake; a draw returns both stakes. 60 seconds per move: running out of time loses. If nobody joins within 30 minutes the stake is refunded.

DAMA 1 VS 1
- Dama 1 vs 1 (menu: Dama 1v1, /dama): Ethiopian draughts for two players on an 8x8 board, 16 men each. Each pays the same stake (200 to 5,000 ETB). Men step one square forward or sideways (never diagonally or back). Jump over an adjacent enemy to capture: you MUST capture when you can and keep jumping with the same piece. A man reaching the far row becomes a king that moves and captures along any line. You win by capturing everything or leaving your opponent with no legal move. The winner gets their stake back + 90% of the opponent's stake; 60 moves in a row without a capture = draw, stakes returned. 60 seconds per move: running out of time loses. If nobody joins within 30 minutes the stake is refunded.

CHESS 1 VS 1
- Chess 1 vs 1 (menu: Games, then Chess, /chess): normal chess for two players. Each pays the same stake (200 to 5,000 ETB); colours are drawn at random. Every move is checked by the server (castling, en passant, promotion, check, checkmate). Checkmate wins; the winner gets their stake back + 90% of the opponent's stake. Stalemate, insufficient material or the 50-move rule = draw, both stakes returned. 2 minutes per move: running out of time loses; you can also resign. If nobody joins within 30 minutes the stake is refunded.
- Chess House Bot: when you create a Chess game that is "Open to anyone" with a 200 ETB stake and nobody joins within 2 minutes, a clearly labelled computer player (the House Bot, Stockfish) may join. It plays very strongly, is limited to a few games per player per day, and pays winners from the house wallet. Other players see your open game in the Chess lobby and can join it first. If you don't want the bot, untick "Open to anyone" and send the link to a friend.

CHALLENGES
- How to play a challenge, creating one: menu Challenges -> + New challenge. Step 1: tap one or more upcoming matches (at least 1) and set your score for each with the up/down arrows. Optional extra picks (each right one is +1 point): Both teams to score, Over/Under 2.5 goals (3 or more = Over) and the Half-time result. Step 2: give it a name, choose the stake (200 ETB or more, in steps of 50), how many players (no limit, 1 vs 1, or a number), optionally type friends' phone numbers (one per line) to invite them, then tap Create and pay. The stake is taken from your wallet and you get a link and a code (GC-XXXXXX) to share.
- How to join a challenge: open the link a friend sent, or type the code (GC-XXXXXX) on the Challenges page, or tap the invitation in "Invitations for you" on the Challenges page. Enter your own score for every match (and answer every extra pick if there are any), then tap Join and pay. The same stake is taken from your wallet. You can only join once.
- Inviting by phone number: friends who already have an account get a message in the app and in Telegram with the matches, the stake and the closing time. A number that is not on GebetaSoccer yet is listed as "not on GebetaSoccer yet": send that person the link; when they sign up with that number and confirm it on Telegram they get the invitation. Nothing is taken from anyone until they join.
- Everyone in a challenge sees everyone's scores straight away, free (no Premium needed); scores are final once a player creates or joins, so nobody can copy or change after seeing. The challenge closes at the first kickoff.
- Points are the same as in rounds (exact score 3, close 1.5, right result 1), plus 1 for each right extra pick. Scores come in automatically a little after each match, with a short delay; the challenge is paid out when every match is over. Tap a player's name on the challenge page to see every score they picked with ticks and crosses.
- Winner and ties: the player with the most points gets their own stake back plus 90% of the other stakes (10% fee only on the money won from others; 2 x 300 ETB: the winner gets 570 ETB). If points are equal the tie-break is: most right results, then most exact scores, then most close picks, then the smallest total goals away from the real scores. If everyone finishes completely level, or all the matches are called off, every stake goes back with no fee.
- If nobody joins before the first kickoff, your stake is refunded in full. Cancelling: while nobody has joined, the creator can cancel before the first kickoff. After the first friend joins, any player can cancel for 15 minutes and every stake goes back; after that nobody can cancel.

PRIVATE LEAGUES
- A private league is your own table for one round's matches, with friends, family or colleagues. It is free (for bragging rights) or paid.
- How to play a league, creating one: menu Leagues -> Create a league. Type a name, choose the round (the matches), choose Free league or Paid league (a paid league has an entry fee of 5 Units or more, 1 Unit = 200 ETB), then tap Create league. A paid league's fee is taken from your wallet when you create it. Then share the link or the code (GEBETA-XXXX) with friends.
- How to join a league: open the link or type the code on the Leagues page, then tap Join. In a paid league the fee is taken from your wallet. Important: joining is not enough. Every member must also place a slip in that round on the Predict page. Your Slip #1 in that round is your league entry. The slip costs the normal round entry fee (usually 1 Unit), separate from the league fee.
- The round locks at the first kickoff. While the matches are played the league table shows each member's points (exact score 3, close 1.5, right result 1, plus slam points, the same scoring as the main game).
- Prize: when the round is finished the leader of a paid league gets their league fee back plus 70% of the other members' fees (equal points share). If you are the only member of a paid league, your fee is refunded. In a free league nobody pays and nobody wins money.

PLAYING FROM OUTSIDE ETHIOPIA
- There are two markets. Ethiopia plays in birr and pays with Telebirr or CBE. Outside Ethiopia plays in dollars and pays with crypto (USDT, TON, BTC, ETH). They have separate prize pools: each player only sees the rounds and challenges of their own market, and they never share a challenge.
- At sign-up choose the country you live in; the phone number must match it (an Ethiopian 09... number needs Ethiopia, a +971 number needs another country). On the Wallet page a new account that has never had money or played can also choose "Where are you playing from?" once, before adding money. After the first money or play the choice cannot be changed by the player; ask support.
- Outside Ethiopia the Wallet shows dollars (the dollar price of 1 Unit is shown on the Wallet page). To add money: Wallet -> Pay with crypto, choose the number of Units, continue, choose the coin on the next page and pay within the time shown. The Units are added automatically after the blockchain confirms; no message to anyone is needed. No Telebirr or CBE numbers are shown there.
- Some countries may not be accepted yet; sign-up then says "not available in your country yet".

INVITING FRIENDS AND EARNING
- Every player has an invite code automatically, shown on the Invite friends page, with a link like www.gebetasoccer.com/register?ref=CODE. When a friend signs up with your link or code you are told in the app, and again when your friend places a bet.
- You earn only when the friend WINS: 5% of GebetaSoccer's cut on a round win and 2% of the fee on a challenge win. Nothing is earned on refunds, and you cannot invite yourself. The commission is paid to your wallet; there is a daily limit of 2.5 Units (500 ETB) per person. You can withdraw it like any other Units.

SALES PEOPLE AND DEPOSITS BY AGENT
- Some trusted people are sales people (collectors) at a commission, set by GebetaSoccer. They see Sales -> Collect deposits in the menu. A normal player does not.
- A sales person adds each player (username or phone number) and the cash that player gave them (at least 1,000 ETB, in steps of 50; not themselves, not the same player twice), then sends the batch to the admin and pays the total by Telebirr or CBE. No receipt photo is asked for. The admin checks the money, then approves the whole batch in one click (every player is credited at once and gets a message) or rejects it with a reason (nobody is credited and the sales person is told why).
- The sales person's commission: a quarter is paid at once when the batch is approved, and the rest is earned as the players play (up to 1.8 times the deposit); if the players do not play for 21 days the unearned part is dropped.
- For a player whose Units came from a sales person: you must play 1.8 times the deposit and wait 7 days before a normal withdrawal. The Wallet shows how much is left to play and the unlock date. Withdrawing early costs a 6% fee, shown before you send the request; your 1 Unit and the locked part stay.

RESPONSIBLE PLAY
- Profile -> Responsible play: Take a break (24 hours, 7 days or 30 days, can't be ended early; withdrawals still work) and a weekly deposit limit (lowering is immediate, raising waits 7 days).
- Play only with money you can afford to lose.
`;
