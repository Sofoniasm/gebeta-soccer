/**
 * Sportsbook-style blocks used on the home page (before login) and the Dashboard (after login):
 * the ad banner, "beat last week's top score" and the top ten matches in big type.
 * Every number shown here is real: no made-up jackpots or scores.
 */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { testRoundIds } from "@/lib/rounds";
import { ETB_PER_UNIT, slipsForPrize } from "@/lib/money";
import type { Lang } from "@/lib/i18n";
import { TrophyIcon } from "./icons";
import { PromoSlider, type Slide } from "./PromoSlider";
import { formatsFor, usdLabel } from "@/lib/formats";

const TEXT = {
  en: {
    play: "Play now",
    pot: "Prize pot right now",
    example: (n: number, win: string) => `With ${n} players the winner gets ${win}`,
    beatA: "Last week's top score",
    beatB: "Can you beat it this week?",
    by: (u: string) => `by ${u}`,
    points: "points",
    top: "Top matches",
    topSub: "Predict the score before kickoff",
    predict: "Predict",
  },
  am: {
    play: "አሁን ይጫወቱ",
    pot: "የአሁኑ የሽልማት ገንዳ",
    example: (n: number, win: string) => `${n} ተጫዋቾች ሲኖሩ አሸናፊው ${win} ያገኛል`,
    beatA: "ባለፈው ሳምንት ከፍተኛው ነጥብ",
    beatB: "በዚህ ሳምንት ሊበልጡት ይችላሉ?",
    by: (u: string) => `በ${u}`,
    points: "ነጥብ",
    top: "ዋና ዋና ጨዋታዎች",
    topSub: "ጨዋታው ከመጀመሩ በፊት ውጤቱን ይገምቱ",
    predict: "ይገምቱ",
  },
} satisfies Record<Lang, unknown>;

/** The sliding ad banner, wholly in the page's language. Every offer is a real rule of the game. */
/** `usdRate` is set for abroad (dollar) players: every amount then reads in dollars, never birr. */
export function PromoBanner({ lang, href, potEtb, prizePct, loggedIn = true, usdRate }: { lang: Lang; href: string; potEtb: number; prizePct: number; loggedIn?: boolean; usdRate?: number }) {
  const { formatEtb } = formatsFor(lang, usdRate);
  const inUsd = usdRate != null && usdRate > 0;
  // The price of one slip and the "big prize" figure, in the player's money.
  const stakeLabel = inUsd ? usdLabel(1, usdRate) : `${ETB_PER_UNIT} ${lang === "am" ? "ብር" : "birr"}`;
  const millionLabel = inUsd ? (lang === "am" ? "1 ሚሊዮን ዶላር" : "$1 million") : lang === "am" ? "1 ሚሊዮን ብር" : "1 million birr";
  const t = TEXT[lang];
  const am = lang === "am";
  // own stake back + the winner's share of everybody else's stake
  const players = 100;
  const exampleWin = ETB_PER_UNIT + Math.round((players - 1) * ETB_PER_UNIT * (prizePct / 100));
  const to = (path: string) => (loggedIn ? path : "/register");
  // How many one-slip stakes a round needs before its winner gets 1,000,000 birr (own stake back + the share of the others).
  const forMillion = slipsForPrize(1_000_000, inUsd ? usdRate : ETB_PER_UNIT, prizePct);
  const millionSlips = forMillion.toLocaleString("en-US");
  const slides: Slide[] = [
    {
      key: "start",
      kicker: am ? "የጨዋታ ትንበያ" : "Score prediction",
      title: am ? `በ${stakeLabel} ይጀምሩ` : `Start with ${stakeLabel}`,
      sub: am ? "የአስር ጨዋታዎችን ውጤቶች በመገመት የተሰበሰበውን ገንዘብ ይውሰዱ" : "Predict the scores of ten matches and take the pot",
      note: am
        ? `18+ · ${t.pot}፦ ${formatEtb(potEtb)} · አሸናፊው ውርርዱን መልሶ ከሌሎቹ ${prizePct}% ይወስዳል።`
        : `18+ · ${t.pot}: ${formatEtb(potEtb)} · The winner gets their stake back + ${prizePct}% of the other stakes. ${t.example(players, formatEtb(exampleWin))}.`,
      cta: t.play,
      href,
      image: "/sports/stadium-aerial.webp",
      art: "/sports/players.webp",
      box: { label: t.pot, value: formatEtb(potEtb), text: t.example(players, formatEtb(exampleWin)) },
    },
    {
      key: "million",
      kicker: am ? "ትልቁ ግብ" : "The big goal",
      title: am ? `በ${stakeLabel} ${millionLabel} ማሸነፍ ይቻላል` : `${stakeLabel} could win you ${millionLabel}`,
      sub: am ? `በአንድ ዙር ${millionSlips} ስሊፖች ሲገቡ` : `when ${millionSlips} slips join one round`,
      note: am
        ? `18+ · ሽልማቱ ከተጫዋቾች ውርርድ የሚመጣ ነው፤ ዋስትና ያለው ጃክፖት አይደለም። የዙሩ አሸናፊ ውርርዱን መልሶ ከሌሎቹ ${prizePct}% ያገኛል፤ እኩል ከሆኑ ይካፈላሉ።`
        : `18+ · The prize comes from players' stakes. It is not a guaranteed jackpot. The round's winner gets their stake back + ${prizePct}% of the other stakes; ties share.`,
      cta: t.play,
      href,
      image: "/sports/stadium-aerial.webp",
      art: "/sports/goal-art.webp",
      box: { label: t.pot, value: formatEtb(potEtb), text: am ? "እያንዳንዱ ተጫዋች ገንዳውን ያሳድጋል" : "Every player makes the pot bigger. Invite your friends." },
    },
    {
      key: "challenge",
      kicker: am ? "ቻሌንጅ" : "Challenge a friend",
      title: am ? "ጓደኛዎን ይፈትኑ" : "Challenge your friend",
      sub: am ? "አንድ ወይም ብዙ ጨዋታ ይምረጡ፤ ብዙ ነጥብ ያለው ያሸንፋል" : "One match or many; the most points wins",
      note: am ? "18+ · አሸናፊው ውርርዱን መልሶ የሌሎቹን 90% ይወስዳል።" : "18+ · The winner gets their stake back + 90% of the other stakes.",
      cta: am ? "ቻሌንጅ ይፍጠሩ" : "New challenge",
      href: to("/challenges/new"),
      image: "/sports/tennis.webp",
      imagePosition: "object-[50%_55%]",
    },
    {
      key: "league",
      kicker: am ? "የግል ሊግ" : "Private leagues",
      title: am ? "የራስዎን ሊግ ይፍጠሩ" : "Start your own league",
      sub: am ? "ከጓደኞች፣ ከቤተሰብና ከሥራ ባልደረቦች ጋር ይወዳደሩ" : "Compete with friends, family and workmates",
      note: am
        ? "18+ · ነጻ ወይም የሚከፈልበት። እያንዳንዱ አባል በዙሩ ስሊፕ ማስገባት አለበት።"
        : "18+ · Free or paid. Every member also places a slip on the round (its normal entry fee).",
      cta: am ? "ሊግ ይፍጠሩ" : "Create a league",
      href: to("/leagues"),
      image: "/sports/stadium-seats.webp",
    },
    {
      key: "games",
      kicker: am ? "ጨዋታዎች" : "Games",
      title: am ? "ገበጣ፣ ዳማ፣ ቼዝ" : "Gebeta, Dama, Chess",
      sub: am ? "ጥያቄ ውድድርና ሰርቫይቨርም አሉ" : "Quiz Royale and Survivor too",
      note: am ? "18+ · ከጓደኞች ጋር ይጫወቱ። የእያንዳንዱ ጨዋታ ደንብ በገጹ ላይ ተጽፏል።" : "18+ · Play with friends. Every game page explains its rules.",
      cta: am ? "ጨዋታዎችን ይመልከቱ" : "See the games",
      href: to("/games"),
      image: "/sports/basketball.webp",
      imagePosition: "object-[50%_35%]",
    },
  ];
  return <PromoSlider slides={slides} labels={am ? { prev: "ቀዳሚ", next: "ቀጣይ" } : { prev: "Previous", next: "Next" }} />;
}

/** The best winning score of the last 7 days. Shows nothing when no real round was settled. */
export async function BeatLastWeek({ lang, href, className = "" }: { lang: Lang; href: string; className?: string }) {
  const t = TEXT[lang];
  const supabase = await createClient();
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await supabase.from("rounds").select("id").eq("status", "settled").gte("settled_at", since).limit(40);
  const ids = ((data ?? []) as { id: number }[]).map((r) => r.id);
  if (ids.length === 0) return null;
  const test = await testRoundIds(supabase, ids);
  const real = ids.filter((id) => !test.has(id));
  if (real.length === 0) return null;
  const { data: w } = await supabase.rpc("get_round_winners", { p_round_ids: real });
  const best = ((w ?? []) as { username: string; points: number }[])
    .map((x) => ({ username: x.username, points: Number(x.points) }))
    .sort((a, b) => b.points - a.points)[0];
  if (!best || best.points <= 0) return null;
  return (
    <Link href={href} className={`flex flex-wrap items-center gap-4 rounded-2xl bg-gold px-5 py-4 text-ink transition hover:bg-gold-soft ${className}`}>
      <TrophyIcon size={34} className="hidden shrink-0 sm:block" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold uppercase tracking-wide [overflow-wrap:anywhere] sm:tracking-widest">
          {t.beatA} · {t.by(best.username)}
        </p>
        <p className="font-ethiopic text-lg font-black sm:text-2xl">{t.beatB}</p>
      </div>
      <p className="text-right">
        <span className="block text-3xl font-black tabular-nums leading-none sm:text-4xl">{best.points}</span>
        <span className="text-[11px] font-extrabold uppercase tracking-widest">{t.points}</span>
      </p>
    </Link>
  );
}

export interface ListedMatch {
  id: number;
  home_team: string;
  away_team: string;
  kickoff_at: string;
  competition: string | null;
  home_crest?: string | null;
  away_crest?: string | null;
}

function Team({ name, crest, right }: { name: string; crest?: string | null; right?: boolean }) {
  return (
    <span className={`flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:gap-2 sm:text-left ${right ? "sm:flex-row-reverse sm:text-right 2xl:flex-row 2xl:text-left" : ""}`}>
      {crest ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={crest} alt="" loading="lazy" className="h-8 w-8 shrink-0 object-contain sm:h-10 sm:w-10" />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold sm:h-10 sm:w-10">{name.slice(0, 2)}</span>
      )}
      <span className="line-clamp-2 max-w-full text-sm font-extrabold leading-tight text-white [overflow-wrap:anywhere] sm:text-xl">{name}</span>
    </span>
  );
}

/** The top matches, big and easy to read. Each row opens the place to predict it. */
export function TopMatches({ lang, matches, hrefFor }: { lang: Lang; matches: ListedMatch[]; hrefFor: (m: ListedMatch) => string }) {
  const { formatKickoff } = formatsFor(lang);
  const t = TEXT[lang];
  if (matches.length === 0) return null;
  return (
    <section>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">
          🔥 {t.top}
        </h2>
        <p className="text-sm text-mist">{t.topSub}</p>
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-2 2xl:grid-cols-5">
        {matches.map((m) => (
          <li key={m.id}>
            <Link href={hrefFor(m)} className="group block overflow-hidden rounded-2xl border border-white/10 bg-card transition hover:border-lilac">
              <div className="flex items-center justify-between gap-3 border-b border-white/5 bg-black/30 px-4 py-2 text-xs">
                <span className="truncate font-extrabold uppercase tracking-wider text-lilac">{m.competition}</span>
                <span className="shrink-0 font-bold text-gold">{formatKickoff(m.kickoff_at)}</span>
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-4 sm:px-4 2xl:grid-cols-1 2xl:justify-items-center 2xl:gap-2.5">
                <Team name={m.home_team} crest={m.home_crest} />
                <span className="rounded-lg bg-lilac px-2.5 py-1.5 text-[11px] font-black uppercase text-ink group-hover:bg-gold">{t.predict}</span>
                <Team name={m.away_team} crest={m.away_crest} right />
              </div>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
