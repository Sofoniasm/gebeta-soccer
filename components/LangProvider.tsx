"use client";

import { createContext, useContext, useMemo } from "react";
import type { Lang } from "@/lib/i18n";
import { makeT } from "@/lib/i18n/app";

const LangContext = createContext<Lang>("en");

/** Gives browser components the language the server picked for this request. */
export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

export function useT() {
  const lang = useContext(LangContext);
  return useMemo(() => makeT(lang), [lang]);
}
