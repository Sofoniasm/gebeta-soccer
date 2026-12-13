import Link from "next/link";
import { Wordmark } from "./Logo";
import { getSiteSettings, telegramHandle } from "@/lib/site-settings";
import { getLang } from "@/lib/i18n-server";
import { localPath } from "@/lib/i18n";
import { COMMON } from "@/lib/i18n/common";
import { FACEBOOK_URL } from "@/lib/config";

export async function SiteFooter() {
  const site = await getSiteSettings();
  const lang = await getLang();
  const t = COMMON[lang];
  const L = t.links;
  const cols: { title: string; links: [string, string][] }[] = [
    { title: t.cols.play, links: [[L.createAccount, "/register"], [L.logIn, "/login"], [L.myPredictions, "/dashboard"], [L.tournaments, "/tournaments"]] },
    { title: t.cols.learn, links: [[L.predictions, "/predictions"], [L.howToPlay, "/how-to-play"], [L.news, "/news"], [L.getApp, "/apps"], [L.terms, "/terms"]] },
    { title: t.cols.company, links: [[L.about, "/about"], [L.business, "/business"], [L.telegram, site.telegram_support], ...(site.telegram_channel ? [[L.channel, site.telegram_channel] as [string, string]] : []), ...(site.telegram_group ? [[L.group, site.telegram_group] as [string, string]] : []), ["TikTok", site.tiktok_url], ["Facebook", FACEBOOK_URL]] },
  ];
  return (
    <footer className="relative border-t border-white/5 bg-ink">
      <div className="mx-auto grid max-w-[1840px] grid-cols-3 gap-x-4 gap-y-8 px-6 py-10 sm:gap-10 sm:py-14 lg:grid-cols-5 lg:px-10">
        <div className="col-span-3 lg:col-span-2">
          <Wordmark className="text-2xl" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-mist">{t.footerTagline}</p>
          <span className="mt-5 inline-flex rounded-full border border-white/15 px-3 py-1 text-xs font-bold text-mist">{t.playResponsibly}</span>
          {site.telegram_channel && (
            <a
              href={site.telegram_channel}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 flex w-fit items-center gap-2 rounded-full bg-sky-500/90 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
            >
              📣 {t.channel.button} · {telegramHandle(site.telegram_channel)}
            </a>
          )}
          {site.telegram_group && (
            <a href={site.telegram_group} target="_blank" rel="noopener noreferrer" className="mt-3 flex w-fit items-center gap-2 rounded-full border border-sky-400/60 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500/20">
              💬 {L.group}
            </a>
          )}
          <a href={site.tiktok_url} target="_blank" rel="noopener noreferrer" className="mt-3 flex w-fit items-center gap-2 rounded-full border border-white/25 px-4 py-2 text-xs font-bold text-white hover:bg-white/10">
            🎵 TikTok · @{site.tiktok_url.split("@")[1]}
          </a>
          <a href={FACEBOOK_URL} target="_blank" rel="noopener noreferrer" className="mt-3 flex w-fit items-center gap-2 rounded-full border border-blue-400/60 px-4 py-2 text-xs font-bold text-white hover:bg-blue-500/20">
            📘 Facebook · Gebeta Soccer
          </a>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <p className="text-[11px] font-bold uppercase tracking-widest text-lilac sm:text-xs">{c.title}</p>
            <ul className="mt-3 space-y-2.5 text-[13px] leading-snug text-mist sm:mt-4 sm:space-y-2 sm:text-sm">
              {c.links.map(([label, href]) => (
                <li key={href}>
                  {href.startsWith("http") ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-white">{label}</a>
                  ) : (
                    <Link href={localPath(href, lang)} className="hover:text-white">{label}</Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/5">
        <div className="mx-auto flex max-w-[1840px] flex-col items-center justify-between gap-2 px-6 py-5 text-xs text-mist/70 sm:flex-row lg:px-10">
          <p>© {new Date().getFullYear()} GebetaSoccer</p>
          <p>{t.bottomNote}</p>
        </div>
      </div>
    </footer>
  );
}
