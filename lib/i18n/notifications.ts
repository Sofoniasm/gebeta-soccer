/**
 * Amharic for notifications. The database and the app write them once, in English;
 * we translate at the moment one is shown (browser, Mini App) or sent (Telegram),
 * so every place uses the same words and older notifications are covered too.
 * A sentence we don't know (an admin's free text, a new message) stays as written.
 * Pure, so it is easy to test: tests/notification-i18n.test.ts has every template.
 */
import { amharicDates, amharicDateYear } from "@/lib/format";
import type { Lang } from "@/lib/i18n";

type Rule = [RegExp, (...groups: string[]) => string];

/** "5 Units (1,000 ETB)" -> "5 ዩኒት (1,000 ብር)" */
const money = (s: string) => s.replace(/\bUnits?\b/g, "ዩኒት").replace(/\bETB\b/g, "ብር");

/** "Chess game CH-1" / "challenge “Derby”" / a round's own name (kept). */
function thing(s: string): string {
  return s
    .replace(/^Chess game /, "የቼዝ ጨዋታ ")
    .replace(/^Dama game /, "የዳማ ጨዋታ ")
    .replace(/^Gebeta game /, "የገበጣ ጨዋታ ")
    .replace(/^Survivor pool /, "ሰርቫይቨር ፑል ")
    .replace(/^Quiz Royale /, "ኲዝ ሮያል ")
    .replace(/^challenge “/, "ቻሌንጅ “")
    .replace(/^league “/, "ሊግ “")
    .replace(/^your round$/, "ዙርዎ")
    .replace(/^the round$/, "ዙሩ")
    .replace(/^a game$/i, "ጨዋታ")
    .replace(/Slip #/g, "ስሊፕ #");
}

/** Why Units came back: the wallet's reference, e.g. "Chess game CH-1 cancelled". */
function reason(s: string): string {
  const m = /^((?:Chess game|Dama game|Gebeta game|Survivor pool|Quiz Royale|Challenge) \S+) (cancelled: it did not start in time|cancelled|nobody joined|left before the start|nobody scored, stake refunded)$/.exec(s);
  if (!m) return s;
  const why: Record<string, string> = {
    "cancelled: it did not start in time": "ተሰርዟል፦ በጊዜው አልተጀመረም",
    cancelled: "ተሰርዟል",
    "nobody joined": "ማንም አልተቀላቀለም",
    "left before the start": "ከመጀመሩ በፊት ወጥተዋል",
    "nobody scored, stake refunded": "ማንም ነጥብ አላገኘም፣ ውርርዱ ተመልሷል",
  };
  return `${thing(m[1].replace(/^Challenge /, "challenge "))} ${why[m[2]]}`.replace(/^challenge /, "ቻሌንጅ ");
}

const TITLES: Rule[] = [
  [/^💰 Deposit received$/, () => "💰 ገንዘብ ገብቷል"],
  [/^💰 Agent deposit added$/, () => "💰 ወኪልዎ ገንዘብ አስገብቷል"],
  [/^✅ Batch (#\d+) approved$/, (n) => `✅ ጥቅል ${n} ጸድቋል`],
  [/^❌ Batch (#\d+) was not approved$/, (n) => `❌ ጥቅል ${n} አልጸደቀም`],
  [/^⚠️ Batch (#\d+) partly approved$/u, (n) => `⚠️ ጥቅል ${n} በከፊል ጸድቋል`],
  [/^🎁 (.+) sent you ([\d,.]+) ETB$/u, (n, a) => `🎁 ${n} ${a} ብር ልኮልዎታል`],
  [/^✅ You sent ([\d,.]+) ETB to (.+)$/u, (a, n) => `✅ ${a} ብር ለ${n} ልከዋል`],
  [/^⏰ Round closes soon$/, () => "⏰ ዙሩ ሊዘጋ ነው"],
  [/^⚽ Today's games$/, () => "⚽ የዛሬ ጨዋታዎች"],
  [/^🔥 Streak bonus$/u, () => "🔥 የተከታታይነት ቦነስ"],
  [/^📊 Your score so far$/u, () => "📊 እስካሁን ያለዎት ውጤት"],
  [/^🔴 Matches are live$/, () => "🔴 ጨዋታዎቹ እየተካሄዱ ነው"],
  [/^🏆 You won!$/, () => "🏆 አሸንፈዋል!"],
  [/^🤝 Sales commission$/, () => "🤝 የሽያጭ ኮሚሽን"],
  [/^❌ Withdrawal (#\d+) not sent$/, (n) => `❌ ወጪ ${n} አልተላከም`],
  [/^↩️ Stake refunded · (.+?)( \(Slip #\d+\))?$/, (r, slip) => `↩️ ውርርድ ተመልሷል · ${thing(r)}${thing(slip ?? "")}`],
  [/^↩️ Units returned$/, () => "↩️ ዩኒት ተመልሷል"],
  [/^➕ Units added$/, () => "➕ ዩኒት ተጨምሯል"],
  [/^➖ Units deducted$/, () => "➖ ዩኒት ተቀንሷል"],
  [/^(♞|♟️|🎲) Stake locked: (.+)$/u, (icon, r) => `${icon} ውርርድ ተይዟል፦ ${thing(r)}`],
  [/^(🛡️|🧠|🤝) You're in: (.+)$/u, (icon, r) => `${icon} ገብተዋል፦ ${thing(r)}`],
  [/^🎟️ Slip (#\d+) placed · (.+)$/u, (n, r) => `🎟️ ስሊፕ ${n} ገብቷል · ${thing(r)}`],
  [/^⚽ You joined (.+)$/, (r) => `⚽ ${thing(r)} ተቀላቅለዋል`],
  [/^⏳ Withdrawal requested$/, () => "⏳ የገንዘብ ማውጫ ጥያቄ ቀርቧል"],
  [/^✅ Withdrawal sent$/, () => "✅ ያወጡት ገንዘብ ተልኳል"],
  [/^📱 Phone confirmed$/, () => "📱 ስልክዎ ተረጋግጧል"],
  [/^❌ League request declined$/, () => "❌ የሊግ ጥያቄዎ ተቀባይነት አላገኘም"],
  [/^📊 Challenge “(.+)” finished$/, (n) => `📊 ቻሌንጅ “${n}” ተጠናቋል`],
  [/^⭐ Premium renewed$/, () => "⭐ ፕሪሚየም ታድሷል"],
  [/^Premium ended$/, () => "ፕሪሚየም አብቅቷል"],
  [/^🤝 A friend challenged you$/, () => "🤝 ጓደኛዎ ፈትኖዎታል"],
  [/^🤝 (Gebeta|Dama|Chess): a draw$/, (g) => `🤝 ${GAME[g]}፦ አቻ`],
  [/^(🎲|♟️|♞) (Gebeta|Dama|Chess): you lost$/u, (icon, g) => `${icon} ${GAME[g]}፦ ተሸንፈዋል`],
  [/^🤝 (.+) challenged you$/, (n) => `🤝 ${n} ፈትኖዎታል`],
  [/^👥 (.+) joined your Quiz Royale$/, (n) => `👥 ${n} ኲዝ ሮያልዎን ተቀላቅሏል`],
  [/^👥 (.+) joined your Survivor pool$/, (n) => `👥 ${n} ሰርቫይቨር ፑልዎን ተቀላቅሏል`],
  [/^(🎲|♟️|♞) (.+) joined your (Gebeta|Dama|Chess) game$/u, (icon, n, g) => `${icon} ${n} የ${GAME[g]} ጨዋታዎን ተቀላቅሏል`],
  [/^🤖 The House Bot joined your Chess game$/, () => "🤖 ሃውስ ቦት የቼዝ ጨዋታዎን ተቀላቅሏል"],
  [/^👥 (.+) joined “(.+)”$/, (n, c) => `👥 ${n} “${c}”ን ተቀላቅሏል`],
  [/^🧠 Quiz Royale is starting!$/, () => "🧠 ኲዝ ሮያል እየጀመረ ነው!"],
  [/^📊 Quiz Royale finished$/, () => "📊 ኲዝ ሮያል ተጠናቋል"],
  [/^🛡️ Survivor pool started!$/u, () => "🛡️ ሰርቫይቨር ፑል ተጀምሯል!"],
  [/^📊 Survivor pool finished$/, () => "📊 ሰርቫይቨር ፑል ተጠናቋል"],
  [/^💀 Survivor: you're out$/, () => "💀 ሰርቫይቨር፦ ወጥተዋል"],
  [/^📅 Survivor: day (\d+) is open$/, (d) => `📅 ሰርቫይቨር፦ ቀን ${d} ተከፍቷል`],
  [/^👋 New friend joined with your link$/, () => "👋 አዲስ ጓደኛ በሊንክዎ ተቀላቅሏል"],
  [/^🎯 (.+) placed a bet$/, (n) => `🎯 ${n} ውርርድ አስገብቷል`],
  [/^🔑 Password changed$/, () => "🔑 የይለፍ ቃል ተቀይሯል"],
  [/^💬 Reply from GebetaSoccer support$/, () => "💬 ከገበታሶከር ድጋፍ የተሰጠ መልስ"],
  [/^📊 (.+): final table$/, (n) => `📊 ${n}፦ የመጨረሻ ሰንጠረዥ`],
];

const GAME: Record<string, string> = { Gebeta: "ገበጣ", Dama: "ዳማ", Chess: "ቼዝ" };

const END: Record<string, string> = {
  "You ran out of time on a move.": "ለመጫወት የተሰጠዎት ሰዓት አልቋል።",
  "You resigned.": "እጅ ሰጥተዋል።",
  "Your opponent had more seeds.": "ተጋጣሚዎ ብዙ ጠጠር ሰብስቧል።",
  "Your opponent won the game.": "ተጋጣሚዎ ጨዋታውን አሸንፏል።",
  "Checkmate.": "ቼክሜት።",
};

const BODIES: Rule[] = [
  // ---- match day
  [/^(\d+) weeks in a row: 0\.5 Unit is in your wallet\. Play it before you can withdraw it\.$/, (n) => `${n} ተከታታይ ሳምንታት፦ 0.5 ዩኒት ዋሌትዎ ገብቷል። ከማውጣትዎ በፊት ይጫወቱበት።`],
  [/^“(.+)”: (\d+) of (\d+) matches played\. Correct results: (\d+), exact scores: (\d+)\.$/, (n, done, total, correct, exact) => `“${n}”፦ ከ${total} ጨዋታዎች ${done} ተጫውተዋል። ትክክለኛ አሸናፊ፦ ${correct}፣ ትክክለኛ ውጤት፦ ${exact}።`],
  [/^“(.+)” closes in about (\d+) hours? \((.+?) EAT\)\. Place your bet before then\.$/, (n, h, when) => `“${n}” በ${h} ሰዓት ገደማ ውስጥ ይዘጋል (${when} የኢትዮጵያ ሰዓት)። ከመዘጋቱ በፊት ውርርድዎን ያስቀምጡ።`],
  [/^(\d+) games? in the next 24 hours, the big one: (.+) v (.+) at (\d{2}:\d{2})\. Make your picks\.$/, (n, a, b, t) => `በቀጣዮቹ 24 ሰዓታት ውስጥ ${n} ጨዋታ አለ፤ ትልቁ ${a} ከ${b} በ${t} ነው። ግምትዎን ያስገቡ።`],
  [/^(\d+) games? in the next 24 hours, starting with (.+) v (.+) at (\d{2}:\d{2})\. Make your picks\.$/, (n, a, b, t) => `በቀጣዮቹ 24 ሰዓታት ውስጥ ${n} ጨዋታ አለ፤ የመጀመሪያው ${a} ከ${b} በ${t} ነው። ግምትዎን ያስገቡ።`],
  [/^“(.+)” closes (.+?) EAT\. Lock your scores before then\.$/, (n, when) => `“${n}” በ${when} (የኢትዮጵያ ሰዓት) ይዘጋል። ከዚያ በፊት ግምቶችዎን ያስገቡ።`],
  [/^“(.+)” has started\. Your points appear as the matches are played\.$/, (n) => `“${n}” ተጀምሯል። ጨዋታዎቹ ሲካሄዱ ነጥብዎ ይታያል።`],
  // ---- wallet
  [/^\+(.+?) added to your wallet\.$/, (a) => `+${money(a)} ወደ ዋሌትዎ ገብቷል።`],
  [/^\+(.+?\)) from (.+?)( \(Slip #\d+\))?\. Congratulations!$/, (a, r, slip) => `+${money(a)} ከ${thing(r)}${thing(slip ?? "")}። እንኳን ደስ አለዎት!`],
  [/^\+(.+?) from a player you invited \((.+)\)\. Thank you!$/, (a, label) => `+${money(a)} ከጋበዙት ተጫዋች (${thing(label)})። እናመሰግናለን!`],
  [/^Reason: (.+?)\. \+(.+?) returned to your wallet\.$/, (why, a) => `ምክንያት፦ ${why === "Rejected" ? "ውድቅ ተደርጓል" : why}። +${money(a)} ወደ ዋሌትዎ ተመልሷል።`],
  [/^\+(.+?) returned to your wallet\.$/, (a) => `+${money(a)} ወደ ዋሌትዎ ተመልሷል።`],
  // ---- collectors (sales people) and the players they deposit for
  [/^\+(.+?\)) were added by your agent\. They can be played right away\. To withdraw them, play ([\d,.]+) Units of games and wait until (.+?)\. Before that you can withdraw early with a 6% fee\.$/, (a, u, d) => `+${money(a)} ወኪልዎ ወደ ዋሌትዎ አስገብቷል። ወዲያውኑ መጫወት ይችላሉ። ለማውጣት ${u} ዩኒት የሚያህል ጨዋታ ይጫወቱና እስከ ${amharicDateYear(d)} ድረስ ይጠብቁ። ከዚያ በፊት በ6% ክፍያ ቀድመው ማውጣት ይችላሉ።`],
  [/^(\d+) players? credited\. Your commission: ([\d,.]+) ETB is in your wallet now, ([\d,.]+) ETB more comes as your players play\.$/, (k, now, later) => `${k} ተጫዋች ገቢ ተደርጎለታል። ኮሚሽንዎ፦ ${now} ብር አሁን ዋሌትዎ ውስጥ ገብቷል፤ ተጨማሪ ${later} ብር ተጫዋቾችዎ ሲጫወቱ ይመጣል።`],
  [/^(\d+) players? credited, (\d+) not credited\. Your commission: ([\d,.]+) ETB is in your wallet now, ([\d,.]+) ETB more comes as your players play\. Open the batch to see why, and settle it with the admin\.$/, (k, skipped, now, later) => `${k} ተጫዋች ገቢ ተደርጎለታል፤ ${skipped} ገቢ አልተደረገለትም። ኮሚሽንዎ፦ ${now} ብር አሁን ዋሌትዎ ውስጥ ገብቷል፤ ተጨማሪ ${later} ብር ተጫዋቾችዎ ሲጫወቱ ይመጣል። ምክንያቱን ለማየት ጥቅሉን ይክፈቱና ከአስተዳዳሪው ጋር ይስማሙ።`],
  [/^The admin did not receive the money, so nobody was credited\.(?: Reason: (.+?)\.)? Check your payment and send the batch again\.$/, (why) => `አስተዳዳሪው ገንዘቡን አላገኘም፤ ስለዚህ ማንም ገቢ አልተደረገለትም።${why ? ` ምክንያት፦ ${why}።` : ""} ክፍያዎን ያረጋግጡና ጥቅሉን እንደገና ይላኩ።`],
  [/^Nobody else joined, so your stake was refunded in full: \+(.+?)\.$/, (a) => `ሌላ ተጫዋች ስላልተቀላቀለ ውርርድዎ ሙሉ በሙሉ ተመልሷል፦ +${money(a)}።`],
  [/^\+(.+?\)) back in your wallet(?:: (.+?))?\.$/, (a, why) => `+${money(a)} ወደ ዋሌትዎ ተመልሷል${why ? `፦ ${reason(why)}` : ""}።`],
  [/^([+−]\d[\d,.]* Units? \([\d,.]+ ETB\))(?:: (.+?))?\.$/, (a, why) => `${money(a)}${why ? `፦ ${why}` : ""}።`],
  [/^(.+?) stake locked\. Win the game to take your stake back \+ 90% of your opponent's stake\.$/, (a) => `${money(a)} ውርርድ ተይዟል። ጨዋታውን ካሸነፉ ውርርድዎን እና የተጋጣሚዎን ውርርድ 90% ያገኛሉ።`],
  [/^(.+?) stake locked\. Pick one team to win each match day: if it doesn't win, you're out\. The last one standing wins the pot\.$/, (a) => `${money(a)} ውርርድ ተይዟል። በየጨዋታ ቀኑ ያሸንፋል ያሉትን አንድ ቡድን ይምረጡ፤ ካላሸነፈ ይወጣሉ። መጨረሻ የቀረው ገንዳውን ይወስዳል።`],
  [/^(.+?) stake locked\. The creator starts the game when enough players have joined\.$/, (a) => `${money(a)} ውርርድ ተይዟል። በቂ ተጫዋቾች ሲገቡ ፈጣሪው ጨዋታውን ያስጀምራል።`],
  [/^(.+?) stake locked\. Everyone can see your scores and they are final\.$/, (a) => `${money(a)} ውርርድ ተይዟል። ሁሉም ግምትዎን ማየት ይችላል፤ ግምትዎም የመጨረሻ ነው።`],
  [/^(.+?) paid\. You can edit your picks until the first kickoff\. Good luck!$/, (a) => `${money(a)} ተከፍሏል። የመጀመሪያው ጨዋታ እስኪጀመር ግምቶችዎን ማስተካከል ይችላሉ። መልካም ዕድል!`],
  [/^(.+?) is on hold for you\. We'll send it to your Telebirr soon\.$/, (a) => `${money(a)} ተይዞልዎታል። በቅርቡ ወደ ቴሌብርዎ እንልካለን።`],
  [/^(.+?) Units \((.+?) ETB\) are on hold and will be sent to Telebirr (.+?)\. You'll get a message when it's paid\.$/, (u, etb, phone) => `${u} ዩኒት (${etb} ብር) ተይዟል፤ ወደ ቴሌብር ${phone} ይላካል። ሲከፈል መልዕክት ይደርስዎታል።`],
  [/^(.+?) Units \((.+?) ETB\) are on hold and will be sent to Telebirr (.+?)\. After the 6% early-exit fee \((.+?) Units?\) you receive (.+?) ETB\. You'll get a message when it's paid\.$/, (u, etb, phone, fee, pay) => `${u} ዩኒት (${etb} ብር) ተይዟል፤ ወደ ቴሌብር ${phone} ይላካል። ከ6% የቅድመ ማውጫ ክፍያ (${fee} ዩኒት) በኋላ ${pay} ብር ይደርስዎታል። ሲከፈል መልዕክት ይደርስዎታል።`],
  [/^([\d,.]+) ETB has been sent to (\+?[\d ]+\d)(?: — (.+?))?\.$/, (etb, phone, note) => `${etb} ብር ወደ ${phone} ተልኳል${note ? ` — ${note}` : ""}።`],
  // ---- account
  [/^Welcome to GebetaSoccer! Top up your wallet on Telegram and join this week's round\.$/, () => "እንኳን ወደ ገበታሶከር በደህና መጡ! በቴሌግራም ዋሌትዎን ይሙሉና የዚህን ሳምንት ዙር ይቀላቀሉ።"],
  [/^Welcome to GebetaSoccer! Add Units with crypto on the Wallet page and join this week's round.$/, () => "እንኳን ወደ ገበታሶከር በደህና መጡ! በዋሌት ገጽ ዩኒት በክሪፕቶ ይጨምሩና የዚህን ሳምንት ዙር ይቀላቀሉ።"],
  [/^Your GebetaSoccer password was just changed with a Telegram code\. If this wasn't you, contact support on Telegram right away\.$/, () => "የገበታሶከር የይለፍ ቃልዎ በቴሌግራም ኮድ አሁን ተቀይሯል። እርስዎ ካልሆኑ ወዲያውኑ በቴሌግራም ድጋፍን ያግኙ።"],
  [/^Your Gebeta Premium was renewed until (.+?)\. You can turn off auto-renew on the Premium page\.$/, (d) => `ገበታ ፕሪሚየምዎ እስከ ${d} ታድሷል። ራስ-ሰር እድሳትን በፕሪሚየም ገጽ ላይ ማጥፋት ይችላሉ።`],
  [/^We could not renew Gebeta Premium \(not enough Units in your wallet\)\. Top up and renew on the Premium page any time\.$/, () => "ዋሌትዎ ላይ በቂ ዩኒት ስለሌለ ገበታ ፕሪሚየምን ማደስ አልቻልንም። ዋሌትዎን ሞልተው በፈለጉ ጊዜ በፕሪሚየም ገጽ ያድሱ።"],
  // ---- leagues and challenges
  [/^Your request to join “(.+)” was not approved\. Message the admin on Telegram if this is a mistake\.$/, (n) => `“${n}”ን ለመቀላቀል ያቀረቡት ጥያቄ አልጸደቀም። ስህተት ከሆነ በቴሌግራም ለአስተዳዳሪው ይጻፉ።`],
  [/^You were the only player, with ([\d.]+) points\.$/, (p) => `ብቸኛው ተጫዋች እርስዎ ነበሩ፣ በ${p} ነጥብ።`],
  [/^You finished #(\d+) of (\d+) with ([\d.]+) points\.( Better luck next time!| Nobody scored more than ([\d.]+) match points, so the league pot goes to the house\.)?$/, (rank, n, p, tail, bar) => `ከ${n} ውስጥ ${rank}ኛ ወጥተዋል፣ በ${p} ነጥብ።${bar ? ` ከ${bar} የጨዋታ ነጥብ በላይ ያገኘ ስለሌለ የሊጉ ገንዳ ለቤቱ ይሆናል።` : tail ? " በሚቀጥለው ይቅናዎት!" : ""}`],
  [/^(\d+) players · pot (.+?) Units \((.+?) ETB\)\.$/, (n, u, etb) => `${n} ተጫዋቾች · ገንዳ ${u} ዩኒት (${etb} ብር)።`],
  [/^“(.+)” · (\d+) match(?:es)? · stake (.+?) ETB\. The winner gets their stake back \+ (\d+)% of the other stakes\. Join before (.+?) EAT\.( Tap to see it and join\.)?$/, (c, n, etb, pct, when, tap) => `“${c}” · ${n} ጨዋታ · ውርርድ ${etb} ብር። አሸናፊው ውርርዱን እና የሌሎቹን ውርርድ ${pct}% ያገኛል። ከ${when} (የኢትዮጵያ ሰዓት) በፊት ይቀላቀሉ።${tap ? " ለማየትና ለመቀላቀል ይንኩ።" : ""}`],
  // ---- Quiz Royale and Survivor
  [/^(\d+) of (\d+) players · pot (.+?) Units\.$/, (n, max, u) => `ከ${max} ተጫዋቾች ${n} ገብተዋል · ገንዳ ${u} ዩኒት።`],
  [/^(\d+) players · pot ([\d,.]+) Units\.$/, (n, u) => `${n} ተጫዋቾች · ገንዳ ${u} ዩኒት።`],
  [/^Open the room now: question 1 starts in a few seconds\.$/, () => "ክፍሉን አሁን ይክፈቱ፦ ጥያቄ 1 በጥቂት ሰከንዶች ውስጥ ይጀምራል።"],
  [/^Pick one team to win before (.+?) EAT\. If it doesn't win, you're out\.$/, (when) => `ከ${when} (የኢትዮጵያ ሰዓት) በፊት ያሸንፋል ያሉትን አንድ ቡድን ይምረጡ። ካላሸነፈ ይወጣሉ።`],
  [/^The pool is over\. (.+) won\. Better luck next time!$/, (names) => `ፑሉ ተጠናቋል። አሸናፊ፦ ${names}። በሚቀጥለው ይቅናዎት!`],
  [/^(.+?)\. Thanks for playing!$/, (why) => `${outReason(why)}። ስለተጫወቱ እናመሰግናለን!`],
  [/^You survived! Pick a new team to win before (.+?) EAT\. (\d+) players are left\.$/, (when, k) => `አልፈዋል! ከ${when} (የኢትዮጵያ ሰዓት) በፊት አዲስ ቡድን ይምረጡ። ${k} ተጫዋቾች ቀርተዋል።`],
  // ---- board games
  [/^The game has started: open it now, moves take (60 seconds|2 minutes)\.$/, (t) => `ጨዋታው ተጀምሯል፦ አሁን ይክፈቱት፤ ለእያንዳንዱ እንቅስቃሴ ${t === "2 minutes" ? "2 ደቂቃ" : "60 ሰከንድ"} አለዎት።`],
  [/^Equal seeds: both stakes are back in your wallets\.$/, () => "እኩል ጠጠር፦ የሁለታችሁም ውርርድ ወደ ዋሌታችሁ ተመልሷል።"],
  [/^Nobody could break through: both stakes are back in your wallets\.$/, () => "ማንም ማሸነፍ አልቻለም፦ የሁለታችሁም ውርርድ ወደ ዋሌታችሁ ተመልሷል።"],
  [/^Both stakes are back in your wallets\.$/, () => "የሁለታችሁም ውርርድ ወደ ዋሌታችሁ ተመልሷል።"],
  [/^(You ran out of time on a move\.|You resigned\.|Your opponent had more seeds\.|Your opponent won the game\.|Checkmate\.) Rematch\?$/, (why) => `${END[why]} እንደገና ይጫወታሉ?`],
  [/^Nobody else joined, so the House Bot \(a computer\) is your opponent\. Open the game now\.$/, () => "ሌላ ሰው ስላልገባ ተጋጣሚዎ ሃውስ ቦት (ኮምፒውተር) ነው። ጨዋታውን አሁን ይክፈቱ።"],
  // ---- friends
  [/^It is in your wallet now\. Play with it first, then it can be withdrawn\.$/, () => "አሁን በዋሌትዎ ውስጥ ነው። መጀመሪያ ይጫወቱበት፤ ከዚያ ማውጣት ይቻላል።"],
  [/^It left your wallet\. A transfer cannot be undone\.$/, () => "ከዋሌትዎ ወጥቷል። የተላከ ዩኒት አይመለስም።"],
  [/^(.+) signed up with your invite link\. You earn when your friends win a round or a challenge\.$/, (n) => `${n} በግብዣ ሊንክዎ ተመዝግቧል። ጓደኞችዎ ዙር ወይም ቻሌንጅ ሲያሸንፉ እርስዎ ያገኛሉ።`],
  [/^(.+) · stake ([\d,.]+) Units\. You earn if they win\.$/, (what, u) => `${thing(what)} · ውርርድ ${u} ዩኒት። ካሸነፈ እርስዎ ያገኛሉ።`],
];

function outReason(why: string): string {
  if (why === "no pick") return "ቡድን አልመረጡም";
  if (why === "Your pick did not win") return "የመረጡት ቡድን አላሸነፈም";
  return why.replace(/^(.+) drew$/, "$1 አቻ ወጣ").replace(/^(.+) lost$/, "$1 ተሸነፈ");
}

function apply(rules: Rule[], text: string): string | null {
  for (const [re, make] of rules) {
    const m = re.exec(text);
    if (m) return make(...m.slice(1));
  }
  return null;
}

/** Wallet messages end with " Balance: 12.5 Units." */
const BALANCE = / Balance: ([\d,.-]+) Units\.$/;

export function translateNotification(title: string, body: string | null, lang: Lang): { title: string; body: string | null } {
  if (lang !== "am") return { title, body };
  const newTitle = apply(TITLES, title);
  // Free text under a title we don't know (admin alerts, results already written in Amharic) is left alone.
  if (newTitle === null || !body) return { title: newTitle ?? title, body };
  // A support reply is the admin's own words.
  if (title.startsWith("💬")) return { title: newTitle, body };
  const bal = BALANCE.exec(body);
  const core = bal ? body.slice(0, bal.index) : body;
  const known = apply(BODIES, core);
  const translated = known === null ? core : amharicDates(known);
  return { title: newTitle, body: bal ? `${translated} ቀሪ ሂሳብ፦ ${bal[1]} ዩኒት።` : translated };
}
