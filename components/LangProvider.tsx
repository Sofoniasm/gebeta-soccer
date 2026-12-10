"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { LANG_COOKIE, type Lang } from "@/lib/i18n";
import { makeT } from "@/lib/i18n/app";
import { formatsFor } from "@/lib/formats";

const LangContext = createContext<Lang>("en");
const UsdRateContext = createContext<number | undefined>(undefined);

/** Gives browser components the language the server picked for this request. */
export function LangProvider({ lang, usdRate, children }: { lang: Lang; usdRate?: number; children: React.ReactNode }) {
  // Once per visit: give the bot this browser's saved choice, if the player never chose one there.
  useEffect(() => {
    try {
      const chosen = new RegExp(`(?:^|; )${LANG_COOKIE}=(am|en)`).exec(document.cookie)?.[1] as Lang | undefined;
      if (!chosen || sessionStorage.getItem("gs_lang_shared") === chosen) return;
      sessionStorage.setItem("gs_lang_shared", chosen);
      shareLang(chosen, true);
    } catch {
      /* private window: nothing to share */
    }
  }, []);
  return (
    <LangContext.Provider value={lang}>
      <UsdRateContext.Provider value={usdRate}>{children}</UsdRateContext.Provider>
    </LangContext.Provider>
  );
}

/** Save the choice for the player's Telegram bot and messages (does nothing when not logged in). */
export function shareLang(lang: Lang, onlyIfUnset = false) {
  fetch("/api/lang", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lang, onlyIfUnset }), keepalive: true }).catch(() => {});
}

export const useLang = () => useContext(LangContext);

export function useT() {
  const lang = useContext(LangContext);
  return useMemo(() => makeT(lang), [lang]);
}

/** Amounts and dates in the page's language. */
export function useFormats() {
  const lang = useContext(LangContext);
  const usdRate = useContext(UsdRateContext);
  return useMemo(() => formatsFor(lang, usdRate), [lang, usdRate]);
}
