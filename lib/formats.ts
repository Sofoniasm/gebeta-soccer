/** Money and kickoff times already set to one language. Pages get it from getFormats() or useFormats(). */
import type { Lang } from "@/lib/i18n";
import { formatDate, formatEtb, formatKickoff } from "@/lib/format";
import { ETB_PER_UNIT, etbLabel, formatUnits, unitsLabel } from "@/lib/money";

/** "$5.00" for `units` at `rate` USD per Unit (the abroad market sees dollars where Ethiopia sees birr). */
export const usdLabel = (units: number, rate: number) =>
  `$${(Math.round(units * rate * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** `usdRate` is set for abroad ("USD" market) players: money then reads in dollars, not birr. */
export function formatsFor(lang: Lang, usdRate?: number) {
  const inUsd = usdRate != null && usdRate > 0;
  return {
    etbLabel: (units: number) => (inUsd ? usdLabel(units, usdRate) : etbLabel(units, lang)),
    unitsLabel: (units: number) => unitsLabel(units, lang),
    formatUnits: (units: number) => (inUsd ? `${unitsLabel(units, lang)} (${usdLabel(units, usdRate)})` : formatUnits(units, lang)),
    formatEtb: (etb: number) => (inUsd ? usdLabel(etb / ETB_PER_UNIT, usdRate) : formatEtb(etb, lang)),
    formatKickoff: (iso: string) => formatKickoff(iso, lang),
    formatDate: (iso: string | Date, options: Intl.DateTimeFormatOptions) => formatDate(iso, lang, options),
  };
}
