/**
 * Sportsbook-style blocks used on the home page (before login) and the Dashboard (after login):
 * the ad banner, "beat last week's top score" and the top ten matches in big type.
 * Every number shown here is real: no made-up jackpots or scores.
 */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { testRoundIds } from "@/lib/rounds";
import { ETB_PER_UNIT } from "@/lib/money";
import { formatEtb, formatKickoff } from "@/lib/format";
import type { Lang } from "@/lib/i18n";
import { TrophyIcon } from "./icons";

const TEXT = {
  en: {
    stake: `Play with just ${ETB_PER_UNIT} birr`,
    play: "Play now",
    how: "How it works",
    pot: "Prize pot right now",
    grows: "Grows with every player",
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
    stake: `በ${ETB_PER_UNIT} ብር ብቻ ይጫወቱ`,
    play: "አሁን ይጫወቱ",
    how: "እንዴት እንደሚሰራ",
    pot: "የአሁኑ የሽልማት ገንዳ",
    grows: "በእያንዳንዱ ተጫዋች ያድጋል",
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

/** The Amharic ad banner. The headline stays Amharic in both languages. */
export function PromoBanner({ lang, href, potEtb, prizePct }: { lang: Lang; href: string; potEtb: number; prizePct: number }) {
  const t = TEXT[lang];
  // own stake back + the winner's share of everybody else's stake
  const players = 100;
  const exampleWin = ETB_PER_UNIT + Math.round((players - 1) * ETB_PER_UNIT * (prizePct / 100));
  return (
    <section className="relative isolate overflow-hidden rounded-3xl border border-lilac/30 bg-ink">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/stadium.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-45" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(105deg,#0a0b0c_0%,rgba(10,11,12,0.85)_45%,rgba(63,174,31,0.55)_100%)]" />
      <div className="grid gap-6 px-5 py-7 sm:px-10 sm:py-10 lg:grid-cols-[1.6fr_1fr] lg:items-center">
        <div className="text-left">
          <p className="font-ethiopic text-4xl font-black leading-tight text-gold sm:text-6xl">በ{ETB_PER_UNIT} ብር ይጀምሩ</p>
          <p className="font-ethiopic mt-3 max-w-xl text-lg font-bold leading-snug text-white sm:text-2xl">
            የአስር ጨዋታዎችን ውጤቶች በመገመት የተሰበሰበውን ገንዘብ ይውሰዱ
          </p>
          <p className="mt-2 text-sm text-white/70">
            {lang === "en" ? `${t.stake}. ` : ""}
            {lang === "am" ? `አሸናፊው ውርርዱን መልሶ ከሌሎቹ ${prizePct}% ይወስዳል።` : `The winner gets their stake back + ${prizePct}% of the other stakes.`}
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href={href} className="rounded-full bg-gold px-8 py-3.5 text-sm font-extrabold uppercase tracking-wider text-ink shadow-lg shadow-gold/25 hover:bg-gold-soft">
              {t.play}
            </Link>
            <Link href={lang === "am" ? "/am/how-to-play" : "/how-to-play"} className="rounded-full border-2 border-lilac px-6 py-3 text-sm font-extrabold uppercase tracking-wider text-lilac hover:bg-lilac hover:text-ink">
              {t.how}
            </Link>
          </div>
        </div>
        <div className="rounded-2xl border border-white/10 bg-black/60 p-5 text-center backdrop-blur">
          <p className="text-xs font-extrabold uppercase tracking-widest text-lilac">{t.pot}</p>
          <p className="mt-2 text-4xl font-black tabular-nums text-white sm:text-5xl">{formatEtb(potEtb)}</p>
          <p className="mt-1 text-xs text-mist">{t.grows}</p>
          <p className="mt-3 rounded-xl bg-lilac/15 px-3 py-2 text-sm font-bold text-lilac-soft">{t.example(players, formatEtb(exampleWin))}</p>
        </div>
      </div>
    </section>
  );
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
      <TrophyIcon size={34} />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-extrabold uppercase tracking-widest">
          {t.beatA} · {t.by(best.username)}
        </p>
        <p className="font-ethiopic text-xl font-black sm:text-2xl">{t.beatB}</p>
      </div>
      <p className="text-right">
        <span className="block text-4xl font-black tabular-nums leading-none">{best.points}</span>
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
    <span className={`flex min-w-0 items-center gap-2 ${right ? "flex-row-reverse text-right" : ""}`}>
      {crest ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={crest} alt="" loading="lazy" className="h-8 w-8 shrink-0 object-contain sm:h-10 sm:w-10" />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-bold sm:h-10 sm:w-10">{name.slice(0, 2)}</span>
      )}
      <span className="line-clamp-2 text-base font-extrabold leading-tight text-white sm:text-xl">{name}</span>
    </span>
  );
}

/** The top matches, big and easy to read. Each row opens the place to predict it. */
export function TopMatches({ lang, matches, hrefFor }: { lang: Lang; matches: ListedMatch[]; hrefFor: (m: ListedMatch) => string }) {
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
      <ol className="mt-4 grid gap-3 lg:grid-cols-2">
        {matches.map((m) => (
          <li key={m.id}>
            <Link href={hrefFor(m)} className="group block overflow-hidden rounded-2xl border border-white/10 bg-card transition hover:border-lilac">
              <div className="flex items-center justify-between gap-3 border-b border-white/5 bg-black/30 px-4 py-2 text-xs">
                <span className="truncate font-extrabold uppercase tracking-wider text-lilac">{m.competition}</span>
                <span className="shrink-0 font-bold text-gold">{formatKickoff(m.kickoff_at)}</span>
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-4 sm:px-4">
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
