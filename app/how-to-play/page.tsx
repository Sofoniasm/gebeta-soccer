import Link from "next/link";
import { getPublicContext } from "@/lib/public";
import { ETB_PER_UNIT, MAX_DEPOSIT_UNITS } from "@/lib/money";
import { getSiteSettings, telegramHandle } from "@/lib/site-settings";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { PageHero } from "@/components/PageHero";
import { SectionTitle } from "@/components/ui";
import { breadcrumbJsonLd, faqJsonLd, pageMeta } from "@/lib/seo";
import { JsonLd } from "@/components/JsonLd";
import { getLang } from "@/lib/i18n-server";
import { localPath, type Lang } from "@/lib/i18n";

const maxEtb = (MAX_DEPOSIT_UNITS * ETB_PER_UNIT).toLocaleString("en-US");

const T = {
  en: {
    metaTitle: "How to Play: Rules, Scoring & FAQ",
    metaDescription:
      "How GebetaSoccer works: predict 10 football scores, exact score 3 points, close 1.5, result 1, Slam Points, tie-breaks, deposits in birr and withdrawals to Telebirr.",
    home: "Home",
    title: "How to play",
    subtitle: "Six steps from sign-up to cash-out. It takes two minutes to learn and a whole season to master.",
    steps: [
      ["Create your account", "Sign up with a username, your phone number, your date of birth and a password. You must be 18 or older."],
      ["Top up your wallet", `Send the money by Telebirr or CBE (from 1,000 ETB up to ${maxEtb} ETB), then send a photo of the receipt to our Telegram bot @GebetaSoccerbot. The account numbers are on your Wallet page and in the Telegram bot (/deposit). 1 Unit = ${ETB_PER_UNIT} ETB.`],
      ["Fill your slip", "Each round has 10 big matches. Type a score for all 10. A slip can only be placed when every match has a score."],
      ["Place your bet", `Placing a slip costs the round's entry fee (usually 1 Unit = ${ETB_PER_UNIT} ETB). Want another go? Place more slips with different scores; each one is paid and competes on its own.`],
      ["Watch the table move", "Points update live as matches finish. Check the leaderboard to see where you stand."],
      ["Win and cash out", "Top the table and you get your stake back + 70% of everyone else's stakes (ties share it). The 30% fee is only taken from what you win from others, never from your own stake. There is always a winner, whatever the score. Withdraw winnings to your phone."],
    ],
    scoringTop: "Scoring",
    scoringBottom: "Points per match",
    scoring: [
      ["3", "Exact", "You predicted the exact score."],
      ["1.5", "Close", "Right result and only one goal away, or two goals away with the same goal difference (1-1 vs 2-2)."],
      ["1", "Result", "Right winner or draw, but not close."],
      ["0", "Wrong", "Wrong result."],
    ],
    slam: "Slam Points",
    slamParts: ["A bonus for correct results across the round: 5–7 correct", ", 8–9 correct", ", all 10 correct", "."],
    faqTop: "Questions",
    faqBottom: "Quick answers",
    faq: [
      ["When does betting close?", "The whole round locks at its first kickoff. Until then you can edit your slips for free and place new ones. After that, no new slips and no changes."],
      ["Can I place more than one slip?", "Yes. Every slip is paid separately and ranked separately (you appear as yourname #1, #2…). If two of your slips finish top, both win. Your Slip #1 is the one that counts in private leagues. Slips can't be refunded once placed."],
      ["Can I see other players' picks?", "Yes. Once a match kicks off, open it from Fixtures or Live & Results to see everyone's picks and how the players split between home win, draw and away win."],
      ["What if a match is postponed?", "A postponed or cancelled match scores 0 for everyone and doesn't count towards Slam Points."],
      ["What if everyone scores badly?", "The best slip still wins. There is no minimum score: every round with players has a winner, and paid private leagues work the same way."],
      ["What is a challenge?", "A private bet with friends. Pick as many upcoming matches as you like (even just one), enter your scores, set a stake (from 200 ETB, any amount up to 10,000,000 ETB) and share the link. Everyone who joins pays the same stake from their wallet and predicts the same matches. The highest score gets their own stake back + 90% of the other players' stakes (ties share it); GebetaSoccer keeps 10% of what the winner wins from others. If nobody joins before the first kickoff, your stake comes back."],
      ["How are ties decided?", "Most correct results, then most exact scores, then most close picks, then the smallest total goal difference. Players still level share the prize equally."],
      ["How fast are withdrawals?", "Units are held from your wallet straight away, and the admin sends the money to your phone, usually within 24 hours."],
      ["Can I play from outside Ethiopia?", "Yes. GebetaSoccer works worldwide. Sign up at gebetasoccer.com and choose your country, open Wallet, tap Pay with crypto, choose how many Units you want and then your coin (USDT, TON, BTC, ETH and more) on the payment page. Your Units are added automatically once the payment is confirmed on the blockchain. After that, play exactly like everyone else. To withdraw, open Wallet, enter your USDT address (TRC-20 or TON) and request a payout. Some countries are not available yet."],
      ["Is my phone number public?", "No. Other players only ever see your username, your picture (if you add one) and your points."],
    ],
    stuck: "Still stuck?",
    message: "Message us on Telegram",
    orRead: "or read the",
    fullRules: "full rules",
  },
  am: {
    metaTitle: "እንዴት እንደሚጫወቱ፦ ደንቦች፣ ነጥብ አሰጣጥ እና ጥያቄዎች",
    metaDescription:
      "ገበታሶከር እንዴት ይሰራል፦ የ10 ጨዋታዎችን ውጤት ይገምቱ፤ ትክክለኛ ውጤት 3 ነጥብ፣ ቅርብ 1.5፣ ትክክለኛ አሸናፊ 1፣ የስላም ነጥቦች፣ እኩል ሲሆን አወሳሰን፣ በብር ገቢ እና ወደ ቴሌብር ወጪ።",
    home: "መነሻ",
    title: "አጨዋወት",
    subtitle: "ከምዝገባ እስከ ገንዘብ ማውጣት ስድስት ደረጃዎች። ለመማር ሁለት ደቂቃ፣ ለመካን ግን ሙሉ የውድድር ዘመን ይወስዳል።",
    steps: [
      ["መለያ ይክፈቱ", "በተጠቃሚ ስም፣ በስልክ ቁጥርዎ፣ በልደት ቀንዎ እና በይለፍ ቃል ይመዝገቡ። ዕድሜዎ 18 ወይም ከዚያ በላይ መሆን አለበት።"],
      ["ዋሌትዎን ይሙሉ", `ገንዘቡን በቴሌብር ወይም በንግድ ባንክ (CBE) ይላኩ (ከ1,000 ብር እስከ ${maxEtb} ብር)፤ ከዚያ የደረሰኙን ፎቶ ለቴሌግራም ቦታችን @GebetaSoccerbot ይላኩ። የሒሳብ ቁጥሮቹ በዋሌት ገጽዎ እና በቴሌግራም ቦቱ (/deposit) አሉ። 1 ዩኒት = ${ETB_PER_UNIT} ብር።`],
      ["ስሊፕዎን ይሙሉ", "እያንዳንዱ ዙር 10 ታላላቅ ጨዋታዎች አሉት። ለ10ሩም ውጤት ያስገቡ። ስሊፕ የሚገባው ሁሉም ጨዋታዎች ውጤት ሲኖራቸው ብቻ ነው።"],
      ["ውርርድዎን ያስገቡ", `ስሊፕ ማስገባት የዙሩን የመግቢያ ክፍያ ይጠይቃል (ብዙውን ጊዜ 1 ዩኒት = ${ETB_PER_UNIT} ብር)። ሌላ ዕድል ይፈልጋሉ? በተለያዩ ውጤቶች ተጨማሪ ስሊፖች ያስገቡ፤ እያንዳንዱ ለብቻው ይከፈላል፣ ለብቻውም ይወዳደራል።`],
      ["ሰንጠረዡን ይከታተሉ", "ጨዋታዎች ሲጠናቀቁ ነጥቦች በቀጥታ ይዘመናሉ። የት እንዳሉ ለማየት የደረጃ ሰንጠረዡን ይመልከቱ።"],
      ["ያሸንፉ፣ ገንዘብዎን ያውጡ", "ሰንጠረዡን ከመሩ የራስዎን ውርርድ መልሰው ያገኛሉ፣ ከሌሎች ተጫዋቾች ውርርድ ደግሞ 70% ያሸንፋሉ (እኩል ከሆኑ ይካፈላሉ)። የ30% ክፍያው ከሌሎች ከሚያሸንፉት ብቻ ይወሰዳል፣ ከራስዎ ውርርድ አይወሰድም። ነጥቡ ምንም ያህል ቢሆን ሁልጊዜ አሸናፊ አለ። ያሸነፉትን ወደ ስልክዎ ያውጡ።"],
    ],
    scoringTop: "ነጥብ አሰጣጥ",
    scoringBottom: "ለእያንዳንዱ ጨዋታ",
    scoring: [
      ["3", "ትክክለኛ", "ትክክለኛውን ውጤት ገምተዋል።"],
      ["1.5", "ቅርብ", "ትክክለኛ አሸናፊ እና በአንድ ጎል ብቻ ልዩነት፣ ወይም በሁለት ጎል ልዩነት ግን ተመሳሳይ የጎል ልዩነት (1-1 እና 2-2)።"],
      ["1", "አሸናፊ", "ትክክለኛ አሸናፊ ወይም አቻ፣ ግን ቅርብ አይደለም።"],
      ["0", "የተሳሳተ", "የተሳሳተ ውጤት።"],
    ],
    slam: "የስላም ነጥቦች",
    slamParts: ["በዙሩ ለትክክለኛ አሸናፊዎች ጉርሻ፦ 5–7 ትክክል", "፣ 8–9 ትክክል", "፣ 10ሩም ትክክል", "።"],
    faqTop: "ጥያቄዎች",
    faqBottom: "አጭር መልሶች",
    faq: [
      ["ውርርድ መቼ ይዘጋል?", "ሙሉው ዙር በመጀመሪያው ጨዋታ መጀመሪያ ሰዓት ይቆለፋል። እስከዚያ ድረስ ስሊፖችዎን በነጻ ማስተካከልና አዳዲስ ማስገባት ይችላሉ። ከዚያ በኋላ አዲስ ስሊፕም ማስተካከልም አይቻልም።"],
      ["ከአንድ በላይ ስሊፕ ማስገባት እችላለሁ?", "አዎ። እያንዳንዱ ስሊፕ ለብቻው ይከፈላል፣ ለብቻውም ደረጃ ይሰጠዋል (ስምዎ #1፣ #2… ሆኖ ይታያል)። ሁለት ስሊፖችዎ ቀዳሚ ከሆኑ ሁለቱም ያሸንፋሉ። በግል ሊጎች የሚቆጠረው ስሊፕ #1 ነው። የገባ ስሊፕ ተመላሽ አይደረግም።"],
      ["የሌሎችን ግምት ማየት እችላለሁ?", "አዎ። ጨዋታው ሲጀምር ከፊክስቸርስ ወይም ከውጤቶች ገጽ ከፍተው የሁሉንም ግምትና ተጫዋቾች በቤት አሸናፊ፣ በአቻ እና በእንግዳ አሸናፊ እንዴት እንደተከፋፈሉ ማየት ይችላሉ።"],
      ["ጨዋታ ከተራዘመስ?", "የተራዘመ ወይም የተሰረዘ ጨዋታ ለሁሉም 0 ነጥብ ነው፤ ለስላም ነጥብም አይቆጠርም።"],
      ["ሁሉም ዝቅተኛ ነጥብ ቢያመጡስ?", "ምርጡ ስሊፕ አሁንም ያሸንፋል። ዝቅተኛ የነጥብ ገደብ የለም፦ ተጫዋች ያለው እያንዳንዱ ዙር አሸናፊ አለው፤ የሚከፈልባቸው የግል ሊጎችም እንዲሁ።"],
      ["ቻሌንጅ ምንድን ነው?", "ከጓደኞች ጋር የግል ውርርድ ነው። የሚመጡ ጨዋታዎችን የፈለጉትን ያህል (አንድ ብቻም ቢሆን) ይምረጡ፣ ውጤትዎን ያስገቡ፣ የውርርድ መጠን ይወስኑ (ከ200 ብር እስከ 10,000,000 ብር) እና ሊንኩን ያጋሩ። የሚቀላቀል ሁሉ ተመሳሳይ መጠን ከዋሌቱ ይከፍላል፣ ተመሳሳይ ጨዋታዎችንም ይገምታል። ከፍተኛ ነጥብ ያመጣ የራሱን ውርርድ መልሶ ያገኛል፣ ከሌሎች ተጫዋቾች ውርርድ ደግሞ 90% ይወስዳል (እኩል ከሆኑ ይካፈላሉ)፤ ገበታሶከር ከሌሎች ከተሸነፈው 10% ይወስዳል። ከመጀመሪያው ጨዋታ በፊት ማንም ካልተቀላቀለ ገንዘብዎ ይመለሳል።"],
      ["እኩል ሲሆኑ እንዴት ይወሰናል?", "በብዛት ትክክለኛ አሸናፊ፣ ከዚያ በብዛት ትክክለኛ ውጤት፣ ከዚያ በብዛት ቅርብ ግምት፣ ከዚያ በትንሹ የጎል ልዩነት። አሁንም እኩል የሆኑ ሽልማቱን በእኩል ይካፈላሉ።"],
      ["ገንዘብ ማውጣት ምን ያህል ይፈጃል?", "ዩኒቶቹ ወዲያውኑ ከዋሌትዎ ይያዛሉ፤ አስተዳዳሪው ገንዘቡን ወደ ስልክዎ ይልካል፣ ብዙውን ጊዜ በ24 ሰዓት ውስጥ።"],
      ["ከኢትዮጵያ ውጭ ሆኜ መጫወት እችላለሁ?", "አዎ። ገበታሶከር በመላው ዓለም ይሰራል። በgebetasoccer.com ላይ አገርዎን መርጠው ይመዝገቡ፣ ዋሌትን ከፍተው «Pay with crypto» ይጫኑ፣ የሚፈልጉትን የዩኒት ብዛት ይምረጡ፣ ከዚያ በክፍያ ገጹ ላይ ኮይንዎን (USDT፣ TON፣ BTC፣ ETH እና ሌሎች) ይምረጡ። ክፍያው በብሎክቼይን ላይ ሲረጋገጥ ዩኒቶችዎ በራስ-ሰር ይጨመራሉ። ከዚያ በኋላ እንደ ሌሎቹ ተጫዋቾች ይጫወታሉ። ገንዘብ ለማውጣት ዋሌትን ከፍተው የUSDT አድራሻዎን (TRC-20 ወይም TON) ያስገቡና ክፍያ ይጠይቁ። አንዳንድ አገሮች ገና አይገኙም።"],
      ["ስልክ ቁጥሬ ለሌሎች ይታያል?", "አይታይም። ሌሎች ተጫዋቾች የሚያዩት የተጠቃሚ ስምዎን፣ ፎቶዎን (ካስገቡ) እና ነጥብዎን ብቻ ነው።"],
    ],
    stuck: "አሁንም ጥያቄ አለዎት?",
    message: "በቴሌግራም ይጻፉልን",
    orRead: "ወይም",
    fullRules: "ሙሉ ደንቦቹን ያንብቡ",
  },
} satisfies Record<Lang, unknown>;

export async function generateMetadata() {
  const lang = await getLang();
  return pageMeta({ title: T[lang].metaTitle, description: T[lang].metaDescription, path: "/how-to-play", lang, translated: true });
}

export default async function HowToPlayPage() {
  const site = await getSiteSettings();
  const lang = await getLang();
  const t = T[lang];
  const { loggedIn } = await getPublicContext();
  return (
    <div className="relative">
      <JsonLd data={faqJsonLd(t.faq as [string, string][])} />
      <JsonLd data={breadcrumbJsonLd([{ name: t.home, path: localPath("/", lang) === "/" ? "" : "/am" }, { name: t.title, path: localPath("/how-to-play", lang) }])} />
      <SiteHeader loggedIn={loggedIn} />
      <PageHero image="/sports/track.webp" title={t.title} subtitle={t.subtitle} />

      <main className="mx-auto max-w-[1700px] px-6">
        <section className="py-16">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
            {t.steps.map(([title, d], i) => (
              <div key={title} className="rounded-[1.5rem] border border-white/5 bg-card/60 p-4 sm:rounded-[2rem] sm:p-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-lilac text-sm font-extrabold text-ink sm:h-10 sm:w-10">{i + 1}</span>
                <p className="mt-3 text-sm font-extrabold sm:mt-4 sm:text-lg">{title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-mist sm:mt-2 sm:text-sm">{d}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="pb-16">
          <SectionTitle top={t.scoringTop} bottom={t.scoringBottom} />
          <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {t.scoring.map(([p, title, d]) => (
              <div key={title} className="rounded-[1.5rem] border border-white/5 bg-card/60 p-4 sm:rounded-[2rem] sm:p-6">
                <p className="text-3xl font-extrabold text-lilac sm:text-4xl">{p}</p>
                <p className="mt-2 text-sm font-bold sm:mt-3 sm:text-base">{title}</p>
                <p className="mt-1 text-xs leading-snug text-mist sm:text-sm">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-[2rem] border border-lilac/25 bg-gradient-to-r from-lilac/15 to-transparent p-6">
            <p className="text-lg font-extrabold">{t.slam}</p>
            <p className="mt-1 text-sm text-mist">
              {t.slamParts[0]} <b className="text-white">+1</b>{t.slamParts[1]} <b className="text-white">+2</b>{t.slamParts[2]} <b className="text-white">+3</b>{t.slamParts[3]}
            </p>
          </div>
        </section>

        <section className="pb-16">
          <SectionTitle top={t.faqTop} bottom={t.faqBottom} />
          <div className="mt-8 space-y-3">
            {t.faq.map(([q, a]) => (
              <details key={q} className="group rounded-[1.5rem] border border-white/5 bg-card/60 p-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-bold">
                  {q} <span className="text-lilac transition group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-mist">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-sm text-mist">
            {t.stuck} <a href={site.telegram_support} target="_blank" rel="noopener noreferrer" className="font-semibold text-lilac">{t.message}</a> {t.orRead}{" "}
            <Link href={localPath("/terms", lang)} className="font-semibold text-lilac">{t.fullRules}</Link>.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
