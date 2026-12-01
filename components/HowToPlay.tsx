import { GUIDES, type GuideKey } from "@/lib/how-to-play";
import { getLang } from "@/lib/i18n-server";

/** The "How to play" box shown on every game page. Open by default for first-time pages (`open`). */
export async function HowToPlay({ game, open = false, className = "mb-5" }: { game: GuideKey; open?: boolean; className?: string }) {
  const lang = await getLang();
  const g = GUIDES[lang][game];
  return (
    <details open={open} className={`group rounded-2xl border border-gold/40 bg-card ${className}`}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-base font-black text-ink">?</span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-extrabold uppercase tracking-wider text-gold">{lang === "am" ? "እንዴት ይጫወታል?" : "How to play"}</span>
          <span className="block text-xs text-mist">{g.what}</span>
        </span>
        <span className="text-gold transition group-open:rotate-180">▾</span>
      </summary>
      <ol className="space-y-2.5 border-t border-white/10 px-4 py-4">
        {g.steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed text-white/90">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-lilac text-xs font-black text-ink">{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
