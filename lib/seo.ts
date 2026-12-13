/**
 * SEO helpers: one function for every public page's title, description,
 * canonical URL and share card, plus the site-wide structured data.
 */
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";
import { TELEGRAM_URL, FACEBOOK_URL } from "@/lib/config";
import { localPath, type Lang } from "@/lib/i18n";

export const BRAND = "GebetaSoccer";
export const DEFAULT_DESCRIPTION =
  "GebetaSoccer is Ethiopia's football score predictor. Predict up to 10 big matches from the Premier League and top European leagues, climb the leaderboard and win the prize pool in birr. Free private leagues with friends. 18+.";

export function pageMeta({
  title,
  description,
  path,
  image = "/og-v2.png",
  type = "website",
  publishedTime,
  lang = "en",
  translated = false,
}: {
  title: string;
  description: string;
  path: string;
  image?: string;
  type?: "website" | "article";
  publishedTime?: string;
  /** Language of this page version. */
  lang?: Lang;
  /** The page also exists in Amharic (/am/...): adds hreflang links for Google. */
  translated?: boolean;
}): Metadata {
  const enUrl = `${SITE_URL}${path}`;
  const amUrl = `${SITE_URL}${localPath(path || "/", "am")}`;
  const url = lang === "am" ? amUrl : enUrl;
  const fullTitle = title.includes(BRAND) ? title : `${title} | ${BRAND}`;
  return {
    title: fullTitle,
    description,
    alternates: translated
      ? { canonical: url, languages: { en: enUrl, am: amUrl, "x-default": enUrl } }
      : { canonical: url },
    openGraph: {
      type,
      url,
      title: fullTitle,
      description,
      siteName: BRAND,
      locale: lang === "am" ? "am_ET" : "en_ET",
      ...(translated ? { alternateLocale: [lang === "am" ? "en_ET" : "am_ET"] } : {}),
      images: [{ url: image, width: 1080, height: 1080, alt: BRAND }],
      ...(publishedTime ? { publishedTime } : {}),
    },
    twitter: { card: "summary_large_image", title: fullTitle, description, images: [image] },
  };
}

/** Organization + WebSite + WebApplication — who we are, for Google and AI assistants. */
export function siteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: BRAND,
        url: SITE_URL,
        logo: `${SITE_URL}/icon-512.png?v=2`,
        sameAs: [TELEGRAM_URL, "https://www.tiktok.com/@gebetasoccer", FACEBOOK_URL],
        areaServed: { "@type": "Country", name: "Ethiopia" },
        contactPoint: { "@type": "ContactPoint", contactType: "customer support", url: TELEGRAM_URL, availableLanguage: ["English", "Amharic"] },
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: BRAND,
        description: DEFAULT_DESCRIPTION,
        inLanguage: "en",
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "WebApplication",
        "@id": `${SITE_URL}/#app`,
        name: BRAND,
        url: SITE_URL,
        applicationCategory: "GameApplication",
        operatingSystem: "Web, Android, iOS, Telegram",
        description:
          "Daily football prediction game: predict the score of 10 matches. Exact score 3 points, close 1.5, correct result 1, plus Slam Points. The top slip gets its stake back plus 70% of the other bets. Private challenges against friends on any number of matches.",
        audience: { "@type": "PeopleAudience", suggestedMinAge: 18 },
        areaServed: { "@type": "Country", name: "Ethiopia" },
        offers: { "@type": "Offer", price: "200", priceCurrency: "ETB", description: "Typical entry: 1 Unit = 200 ETB per round" },
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
    ],
  };
}

export function faqJsonLd(faq: [string, string][]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${SITE_URL}${it.path}` })),
  };
}
