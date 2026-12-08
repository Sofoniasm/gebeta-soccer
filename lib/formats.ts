/** Money and kickoff times already set to one language. Pages get it from getFormats() or useFormats(). */
import type { Lang } from "@/lib/i18n";
import { formatDate, formatEtb, formatKickoff } from "@/lib/format";
import { etbLabel, formatUnits, unitsLabel } from "@/lib/money";

export function formatsFor(lang: Lang) {
  return {
    etbLabel: (units: number) => etbLabel(units, lang),
    unitsLabel: (units: number) => unitsLabel(units, lang),
    formatUnits: (units: number) => formatUnits(units, lang),
    formatEtb: (etb: number) => formatEtb(etb, lang),
    formatKickoff: (iso: string) => formatKickoff(iso, lang),
    formatDate: (iso: string | Date, options: Intl.DateTimeFormatOptions) => formatDate(iso, lang, options),
  };
}
