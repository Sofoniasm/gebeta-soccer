/**
 * Amharic for the logged-in app. The key is the English sentence itself, so a
 * screen reads naturally in the code and anything not translated yet simply
 * shows in English. Values in {braces} are filled in by t(text, { name: value }).
 * Pure, so it is unit-tested (every translation must keep the same {values}).
 */
import type { Lang } from "@/lib/i18n";

export const AM: Record<string, string> = {
  // ---- menu and top bar
  "Play": "ጨዋታ",
  "My game": "የእኔ ጨዋታ",
  "Manage": "አስተዳደር",
  "Dashboard": "ዋና ገጽ",
  "To-do": "የሚጠብቁኝ",
  "Challenges": "ቻሌንጆች",
  "Challenge": "ቻሌንጅ",
  "New challenge": "አዲስ ቻሌንጅ",
  "Leagues": "ሊጎች",
  "Private leagues": "የግል ሊጎች",
  "Fixtures": "የጨዋታ መርሃ ግብር",
  "Leaderboard": "የደረጃ ሰንጠረዥ",
  "Games": "ጨዋታዎች",
  "Results": "ውጤቶች",
  "News": "ዜና",
  "Career": "ታሪኬ",
  "Certificates": "የምስክር ወረቀቶች",
  "Wallet": "ዋሌት",
  "Invite friends": "ጓደኛ ይጋብዙ",
  "Premium": "ፕሪሚየም",
  "Profile": "መገለጫ",
  "Help": "እገዛ",
  "Notifications": "ማሳወቂያዎች",
  "Predict": "ይገምቱ",
  "Menu": "ምናሌ",
  "Open menu: all pages": "ምናሌ ክፈት፦ ሁሉም ገጾች",
  "Close menu": "ምናሌ ዝጋ",
  "All pages": "ሁሉም ገጾች",
  "Log out": "ውጣ",
  "Sign out": "ውጣ",
  "Wallet balance": "የዋሌት ቀሪ ሂሳብ",
  "Admin panel": "የአስተዳዳሪ ገጽ",
  "Admin": "አስተዳዳሪ",
  "Language": "ቋንቋ",

  // ---- age gate and notices
  "You're taking a break until {date}. Betting is paused; you can still withdraw.": "እስከ {date} እረፍት ላይ ነዎት። ውርርድ ቆሟል፤ ገንዘብ ማውጣት ይችላሉ።",
  "Add your date of birth (18+ only) to play. Until then you can only use your Profile and Wallet.": "ለመጫወት የትውልድ ቀንዎን ያስገቡ (18+ ብቻ)። እስከዚያ መገለጫና ዋሌት ብቻ መጠቀም ይችላሉ።",
  "Confirm your age to play": "ለመጫወት ዕድሜዎን ያረጋግጡ",
  "GebetaSoccer is for players aged 18 or older. Enter your date of birth once to unlock predictions, rounds, challenges and leagues. It can't be changed later, so enter it exactly as on your ID.":
    "ገበጣሶከር ዕድሜያቸው 18 እና ከዚያ በላይ ለሆኑ ተጫዋቾች ብቻ ነው። ትንበያ፣ ዙሮች፣ ቻሌንጆችና ሊጎችን ለመክፈት የትውልድ ቀንዎን አንድ ጊዜ ያስገቡ። በኋላ መቀየር አይቻልም፤ ልክ በመታወቂያዎ እንዳለው ያስገቡ።",
  "Under 18? You can't play for now. If you have Units, you can still withdraw them in your Wallet.": "ከ18 ዓመት በታች ነዎት? ለአሁን መጫወት አይችሉም። ዩኒት ካለዎት ከዋሌትዎ ማውጣት ይችላሉ።",

  // ---- top of the Dashboard
  "Good morning": "እንደምን አደሩ",
  "Good afternoon": "እንደምን ዋሉ",
  "Good evening": "እንደምን አመሹ",
  "Balance": "ቀሪ ሂሳብ",
  "{n} slips to place in the next 24 hours": "በሚቀጥሉት 24 ሰዓታት የሚያስገቧቸው {n} ስሊፖች አሉ",
  "Go": "ይሂዱ",
  "Today's round": "የዛሬው ዙር",
  "Next matches": "ቀጣይ ጨዋታዎች",
  "Bet a friend": "ከጓደኛ ይወራረዱ",
  "Play your group": "ከቡድንዎ ጋር",
  "Quiz": "ጥያቄ",
  "Daily questions": "የዕለቱ ጥያቄዎች",
  "Invite": "ይጋብዙ",
  "Earn commission": "ኮሚሽን ያግኙ",
  "Table": "ሰንጠረዥ",
  "Who's on top": "ማን ይመራል",
  "{n} hours": "{n} ሰዓት",
  "{n} slips to place": "{n} ስሊፕ ይቀራል",
  "All set": "ሁሉም ተሟልቷል",
  "Upcoming": "ቀጣይ",
  "Live & Results": "ቀጥታና ውጤቶች",
  "Open · locks {time} EAT": "ክፍት · {time} ይዘጋል",
  "In play": "በጨዋታ ላይ",
  "No players yet": "እስካሁን ተጫዋች የለም",
  "{n} players": "{n} ተጫዋቾች",
  "1 player": "1 ተጫዋች",

  // ---- results tab
  "No results yet": "እስካሁን ውጤት የለም",
  "Matches from your rounds appear here once they kick off.": "የዙሮችዎ ጨዋታዎች ሲጀመሩ እዚህ ይታያሉ።",
  "no pick": "ግምት የለም",
  "Tap a match to see everyone's picks.": "የሁሉንም ግምት ለማየት ጨዋታውን ይጫኑ።",

  // ---- round card
  "Current round": "የአሁኑ ዙር",
  "In progress": "በሂደት ላይ",
  "Last round": "ያለፈው ዙር",
  "{n} matches · entry {fee}": "{n} ጨዋታዎች · መግቢያ {fee}",
  "all kickoffs {hours}": "ጨዋታዎቹ የሚጀመሩት {hours}",
  "Locks at {time} EAT": "{time} ይዘጋል",
  "Locked at {time} EAT": "{time} ተዘግቷል",
  "(first kickoff)": "(የመጀመሪያው ጨዋታ)",
  "You can win": "ማሸነፍ የሚችሉት",
  "Prize pot": "የሽልማት ገንዳ",
  "winner gets their stake back + {pct}% of the other {amount} in bets": "አሸናፊው ውርርዱን መልሶ ከሌሎቹ {amount} ውርርድ {pct}% ያገኛል",
  "If one of your slips wins": "ከስሊፖችዎ አንዱ ካሸነፈ",
  "Your stake back": "ውርርድዎ ተመላሽ",
  "From other players": "ከሌሎች ተጫዋቾች",
  "From your other slips": "ከሌሎቹ ስሊፖችዎ",
  "You get": "የሚያገኙት",
  "You paid (slips: {n})": "የከፈሉት (ስሊፕ፦ {n})",
  "Profit": "ትርፍ",
  "Each slip is its own bet, so our {pct}% fee is also taken from your other slips.": "እያንዳንዱ ስሊፕ የራሱ ውርርድ ነው፤ ስለዚህ {pct}% ክፍያው ከሌሎቹ ስሊፖችዎም ይወሰዳል።",
  "{n} slips": "{n} ስሊፖች",
  "1 slip": "1 ስሊፕ",
  "Betting closes in": "ውርርድ የሚዘጋው ከ",
  "Betting closed": "ውርርድ ተዘግቷል",
  "{n} slips placed": "{n} ስሊፖች ገብተዋል",
  "1 slip placed": "1 ስሊፕ ገብቷል",
  "Your Slip #1 also counts in your leagues: {names}": "ስሊፕ #1 በሊጎችዎም ይቆጠራል፦ {names}",
  "Place a slip to play.": "ለመጫወት ስሊፕ ያስገቡ።",

  // ---- no open round
  "Waiting for the next round": "ቀጣዩን ዙር በመጠበቅ ላይ",
  "Rounds open by themselves for the weekend, the Champions League and busy midweeks, when at least 8 matches are played within two days.":
    "ዙሮች በራሳቸው ይከፈታሉ፦ ለሳምንት መጨረሻ፣ ለሻምፒዮንስ ሊግ እና ጨዋታ ለሚበዛበት የሳምንት አጋማሽ፤ በሁለት ቀን ውስጥ ቢያንስ 8 ጨዋታዎች ሲኖሩ።",
  "No league matches in the next few days, usually an international break. Rounds open by themselves as soon as the leagues are back.":
    "በሚቀጥሉት ቀናት የሊግ ጨዋታ የለም፤ ብዙ ጊዜ በብሔራዊ ቡድኖች ዕረፍት ምክንያት ነው። ሊጎቹ ሲመለሱ ዙሮች በራሳቸው ይከፈታሉ።",
  "Next kickoff in": "ቀጣዩ ጨዋታ የሚጀመረው ከ",
  "{name} is finished.": "{name} ተጠናቋል።",
  "See the results": "ውጤቱን ይመልከቱ",
  "Top up your wallet so you're ready.": "ዝግጁ ለመሆን ዋሌትዎን ይሙሉ።",
  "Top up wallet": "ዋሌት ይሙሉ",
  "Create a round now": "አሁን ዙር ይፍጠሩ",
  "Recent winners": "የቅርብ አሸናፊዎች",
  "No winner this round.": "በዚህ ዙር አሸናፊ የለም።",
  "pool {amount}": "ገንዳ {amount}",
  "settled {time} EAT": "የተጠናቀቀው {time}",
  "{n} pts": "{n} ነጥብ",
  "won {amount}": "{amount} አሸንፏል",
  "beat {n} other slips": "{n} ሌሎች ስሊፖችን በልጧል",
  "My results": "የእኔ ውጤቶች",

  // ---- betting slip
  "Slip #{n}": "ስሊፕ #{n}",
  "New slip": "አዲስ ስሊፕ",
  "Your first slip": "የመጀመሪያ ስሊፕዎ",
  "Fill in all {n} scores, then place your bet for {fee}. You can edit it free until the first kickoff. No refunds once placed.":
    "ሁሉንም {n} ውጤቶች ይሙሉ፤ ከዚያ በ{fee} ውርርድዎን ያስገቡ። የመጀመሪያው ጨዋታ እስኪጀመር በነጻ ማስተካከል ይችላሉ። ከገባ በኋላ ገንዘቡ አይመለስም።",
  "Tip: use different scores from your other slips.": "ምክር፦ ከሌሎቹ ስሊፖችዎ የተለዩ ውጤቶች ያስገቡ።",
  "Copy Slip #{n}": "ስሊፕ #{n}ን ቅዳ",
  "More slips, more chances.": "ብዙ ስሊፕ፣ ብዙ ዕድል።",
  "Each slip is its own bet with its own scores, so several different slips cover more results. Each costs {fee}, and nothing is guaranteed.":
    "እያንዳንዱ ስሊፕ የራሱ ውጤቶች ያሉት የተለየ ውርርድ ነው፤ ስለዚህ የተለያዩ ስሊፖች ብዙ ውጤቶችን ይሸፍናሉ። እያንዳንዱ {fee} ያስከፍላል፤ ማሸነፍ ዋስትና የለውም።",
  "Add another slip": "ሌላ ስሊፕ ጨምር",
  "The matches for this round will appear soon.": "የዚህ ዙር ጨዋታዎች በቅርቡ ይታያሉ።",
  "Betting for this round is closed.": "የዚህ ዙር ውርርድ ተዘግቷል።",
  "LIVE": "ቀጥታ",
  "Postponed": "ተላልፏል",
  "Locked": "ተቆልፏል",
  "Form guide:": "የአቋም መመሪያ፦",
  "Draw": "አቻ",
  "Final:": "የመጨረሻ ውጤት፦",
  "+{n} pts": "+{n} ነጥብ",
  "Slip #{n} total:": "የስሊፕ #{n} ድምር፦",
  "(plus Slam Points)": "(ከስላም ነጥቦች በተጨማሪ)",
  "{picked}/{total} picked": "{picked}/{total} ተሞልቷል",
  "costs {fee}": "ዋጋ {fee}",
  "unsaved changes": "ያልተቀመጠ ለውጥ",
  "Place bet": "ውርርድ ያስገቡ",
  "{n} to go": "{n} ይቀራል",
  "Top up": "ዋሌት ይሙሉ",
  "Save changes": "ለውጡን አስቀምጥ",
  "Saved ✓": "ተቀምጧል ✓",

  // ---- page titles
  "Gebeta Premium ⭐": "ገበጣ ፕሪሚየም ⭐",
  "Profile & settings": "መገለጫና ቅንብሮች",
  "League not found": "ሊጉ አልተገኘም",
  "Slip": "ስሊፕ",

  // ---- messages after placing or saving a slip
  "Add your date of birth on your Profile before betting (18+ only).": "ከመወራረድዎ በፊት በመገለጫዎ የትውልድ ቀንዎን ያስገቡ (18+ ብቻ)።",
  "You must be 18 or older to bet.": "ለመወራረድ ዕድሜዎ 18 እና ከዚያ በላይ መሆን አለበት።",
  "Please confirm your phone number first.": "እባክዎ መጀመሪያ ስልክ ቁጥርዎን ያረጋግጡ።",
  "Not enough units in your wallet. Top up via Telebirr and send the receipt on Telegram.": "ዋሌትዎ ውስጥ በቂ ዩኒት የለም። በቴሌብር ይሙሉና ደረሰኙን በቴሌግራም ይላኩ።",
  "Fill in a score for every match first.": "መጀመሪያ ለሁሉም ጨዋታዎች ውጤት ያስገቡ።",
  "Betting is closed — the round locked at the first kickoff.": "ውርርድ ተዘግቷል፤ ዙሩ በመጀመሪያው ጨዋታ ተቆልፏል።",
  "That slip wasn't found.": "ስሊፑ አልተገኘም።",
  "Something went wrong. Please try again.": "ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።",
  "Fill in a score (0–20) for every match first.": "መጀመሪያ ለሁሉም ጨዋታዎች ውጤት (0–20) ያስገቡ።",
  "Every match needs a score (0–20).": "እያንዳንዱ ጨዋታ ውጤት ያስፈልገዋል (0–20)።",
  "Slip #{n} placed! You can still edit it for free until the first kickoff.": "ስሊፕ #{n} ገብቷል! የመጀመሪያው ጨዋታ እስኪጀመር በነጻ ማስተካከል ይችላሉ።",
  "Changes saved.": "ለውጡ ተቀምጧል።",
  "Next lock in": "ቀጣዩ የሚቆለፈው ከ",

  // ---- crowd picks
  "Crowd picks": "የብዙዎች ግምት",
  "How the crowd picked": "ብዙዎች እንዴት ገመቱ",
  "See how everyone else is picking before you bet": "ከመወራረድዎ በፊት ሌሎች እንዴት እንደገመቱ ይመልከቱ",
  "Free for everyone once the round locks": "ዙሩ ሲቆለፍ ለሁሉም ነጻ",
  "Unlock with Premium": "በፕሪሚየም ይክፈቱ",
  "Shown once at least 5 slips are in, so nobody's own picks can be worked out. Check back soon.": "የማንም የግል ግምት እንዳይታወቅ ቢያንስ 5 ስሊፖች ሲገቡ ይታያል። ቆይተው ይመለሱ።",
  "most picked": "በብዛት የተመረጠ",
  "Home": "ባለሜዳ",
  "Away": "እንግዳ",

  // ---- Games page
  "Pick a game. Paid games use your wallet: everyone pays the same stake, the winner takes their stake back plus 90% of the others'. Invite friends with a link.":
    "ጨዋታ ይምረጡ። የሚከፈልባቸው ጨዋታዎች ከዋሌትዎ ይከፈላሉ፦ ሁሉም እኩል ይከፍላል፤ አሸናፊው ውርርዱን መልሶ የሌሎቹን 90% ይወስዳል። ጓደኞችን በሊንክ ይጋብዙ።",
  "Daily Quiz": "የዕለቱ ጥያቄ",
  "Free · solo": "ነጻ · ለብቻ",
  "5 football questions a day, 20 seconds each. Climb the monthly leaderboard.": "በቀን 5 የእግር ኳስ ጥያቄዎች፣ ለእያንዳንዱ 20 ሰከንድ። በወርሃዊ ሰንጠረዥ ከፍ ይበሉ።",
  "Quiz Royale": "ኲዝ ሮያል",
  "3-6 players · stake": "3-6 ተጫዋች · በውርርድ",
  "10 fast questions, 15 seconds each. Highest score takes the pot.": "10 ፈጣን ጥያቄዎች፣ ለእያንዳንዱ 15 ሰከንድ። ከፍተኛ ነጥብ ያለው ገንዳውን ይወስዳል።",
  "Survivor pools": "ሰርቫይቨር ፑሎች",
  "3-20 players · stake": "3-20 ተጫዋች · በውርርድ",
  "Pick one winning team every match day. Lose or draw and you're out. Last one standing wins.": "በየጨዋታ ቀኑ አንድ የሚያሸንፍ ቡድን ይምረጡ። ከተሸነፈ ወይም አቻ ከወጣ ይወጣሉ። መጨረሻ የቀረው ያሸንፋል።",
  "Gebeta 1 vs 1": "ገበጣ 1 ለ 1",
  "2 players · stake": "2 ተጫዋች · በውርርድ",
  "The Ethiopian seed game. Sow, capture, go again. Most seeds wins your opponent's stake.": "የኢትዮጵያ የገበጣ ጨዋታ። ይዝሩ፣ ይብሉ፣ ደግመው ይጫወቱ። ብዙ ጠጠር ያለው የተቃራኒውን ውርርድ ያሸንፋል።",
  "Dama 1 vs 1": "ዳማ 1 ለ 1",
  "Ethiopian draughts. Jump to capture, crown a king, block your opponent.": "የኢትዮጵያ ዳማ። ዘለው ይብሉ፣ ንጉሥ ያንግሡ፣ ተቃራኒዎን ይዝጉ።",
  "Chess 1 vs 1": "ቼዝ 1 ለ 1",
  "Full chess with real rules, checked by the server. Checkmate your opponent to win the pot.": "ሙሉ ቼዝ ከትክክለኛ ደንቦች ጋር። ተቃራኒዎን ማት አድርገው ገንዳውን ያሸንፉ።",
};

export type Vars = Record<string, string | number>;
export type T = (english: string, vars?: Vars) => string;

export function translate(lang: Lang, english: string, vars?: Vars): string {
  const text = lang === "am" ? (AM[english] ?? english) : english;
  return vars ? text.replace(/\{(\w+)\}/g, (all, key: string) => (key in vars ? String(vars[key]) : all)) : text;
}

export const makeT =
  (lang: Lang): T =>
  (english, vars) =>
    translate(lang, english, vars);
