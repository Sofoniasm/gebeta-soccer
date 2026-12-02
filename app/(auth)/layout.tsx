import { Logo } from "@/components/ui";
import { FlowLines } from "@/components/FlowLines";
import { CheckIcon } from "@/components/icons";
import { Jerseys } from "@/components/Jerseys";
import { LangSwitch } from "@/components/LangSwitch";
import { getLang } from "@/lib/i18n-server";
import { localPath } from "@/lib/i18n";
import { PAGES } from "@/lib/i18n/pages";
import { pickAuthPicture } from "@/lib/auth-pictures";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = PAGES[lang].auth;
  const pic = pickAuthPicture(); // a different picture on different visits
  return (
    <div className="relative grid min-h-dvh overflow-x-clip lg:grid-cols-[minmax(0,1fr)_26rem] xl:grid-cols-[minmax(0,1fr)_29rem]">
      {/* Left: brand panel with the players, the bigger part of the screen (desktop only) */}
      <aside className="relative hidden overflow-hidden bg-ink lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:self-start lg:p-12">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/stadium.webp" alt="" className="animate-pitch-zoom absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0a0b0c]/85 via-[#17181b]/60 to-[#0a0b0c]/90" />
        <FlowLines />
        <Logo size="lg" className="relative" href={localPath("/", lang)} />
        <div className="relative flex flex-col items-start gap-8 py-8 xl:flex-row xl:items-center xl:justify-center xl:gap-10 2xl:gap-16">
          <div className="max-w-xs shrink-0 2xl:max-w-sm">
            <h2 className="text-4xl font-extrabold leading-tight 2xl:text-5xl 2xl:leading-tight">
              <span className="text-lilac">{t.h2.a}</span>{t.h2.b}
              <br />
              {t.h2.c}<span className="text-lilac">{t.h2.d}</span>
            </h2>
            <ul className="mt-8 space-y-3 text-sm text-mist 2xl:text-base">
              {t.points.map((p) => (
                <li key={p} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-lilac/20 text-lilac">
                    <CheckIcon size={14} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
          {/* The photo is small (520px wide), so it is not stretched much past that: it stays sharp. */}
          <div className="w-full max-w-[38rem] 2xl:max-w-[52rem]">
          <figure className="w-full overflow-hidden rounded-[2rem] border-2 border-lilac/50 shadow-[0_24px_70px_-12px_rgba(126,242,59,0.35)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pic.src} alt="" width={520} height={325} style={{ objectPosition: pic.position }} className="block aspect-[8/5] w-full object-cover" />
          </figure>
          <Jerseys lang={lang} className="relative -mt-10 gap-1 2xl:-mt-16" shirt="w-24 2xl:w-36" />
          </div>
        </div>
        <p className="relative text-xs text-white/70">{t.responsible}</p>
      </aside>

      {/* Right: a narrow column for the form */}
      <main className="relative flex flex-col items-center justify-center px-4 py-4 sm:px-5 sm:py-10 lg:border-l lg:border-white/10 lg:bg-plum lg:px-6 lg:py-6">
        <div className="pointer-events-none absolute inset-0 lg:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/stadium.webp" alt="" className="h-full w-full object-cover opacity-30" />
          <div className="absolute inset-0 bg-gradient-to-b from-[#0a0b0c]/70 via-plum/85 to-plum" />
        </div>
        <div className="relative w-full max-w-md space-y-3 sm:space-y-6 lg:max-w-sm lg:space-y-4">
          <div className="flex justify-end">
            <LangSwitch />
          </div>
          <div className="text-center lg:hidden">
            <Logo size="lg" href={localPath("/", lang)} />
          </div>
          {/* Phones: the players above the form, kept short so the form stays in view. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pic.src} alt="" width={520} height={325} style={{ objectPosition: pic.position }} className="h-24 w-full rounded-3xl border border-lilac/40 object-cover sm:h-36 lg:hidden" />
          <Jerseys lang={lang} className="relative !-mt-9 sm:!-mt-10 lg:hidden" shirt="w-11 sm:w-14" />
          <div className="rounded-[2rem] border border-white/[0.07] bg-card/60 p-5 shadow-2xl shadow-black/30 backdrop-blur sm:p-9 lg:p-6">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
