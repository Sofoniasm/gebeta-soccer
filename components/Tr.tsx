"use client";

import { useT } from "./LangProvider";
import type { Vars } from "@/lib/i18n/app";

/** One translated sentence, for components used on both the server and the browser. */
export function Tr({ text, vars }: { text: string; vars?: Vars }) {
  const t = useT();
  return <>{t(text, vars)}</>;
}
