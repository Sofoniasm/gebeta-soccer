import { formatsFor } from "@/lib/formats";

/**
 * Rewrites birr amounts inside a fixed message ("200 ETB", "1,000–10,000 ETB") into dollars for a
 * player abroad. Without a dollar rate (Ethiopia) the text is returned untouched, so its Amharic
 * translation still matches. Display only.
 */
export function inPlayerMoney(text: string, usdRate?: number): string {
  if (!usdRate || usdRate <= 0) return text;
  const { formatEtb } = formatsFor("en", usdRate);
  const money = (n: string) => formatEtb(Number(n.replace(/,/g, "")));
  return text.replace(/(\d[\d,]*)(?:–(\d[\d,]*))? ETB/g, (_all, a: string, b?: string) =>
    b ? `${money(a)}–${money(b)}` : money(a),
  );
}
