import { ETB_PER_UNIT } from "@/lib/money";

/**
 * Notification and bot texts are written in birr ("5 Units (1,000 ETB)", "1,000 ብር"). For players in the abroad
 * market, show the same amounts in dollars: "(1,000 ETB)" becomes "($7.50)" at `usdPerUnit` dollars per Unit.
 * Display only; the ledger stays in Units.
 */
export function usdText(text: string, usdPerUnit: number): string {
  return text.replace(/(\d[\d,]*(?:\.\d+)?) ?(?:ETB|ብር)(?![A-Za-z])/g, (m, n: string) => {
    const etb = Number(n.replace(/,/g, ""));
    if (!Number.isFinite(etb)) return m;
    const usd = (etb / ETB_PER_UNIT) * usdPerUnit;
    return `$${usd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  });
}
