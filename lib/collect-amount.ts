/** "1,500", "1500 birr", "2000 ETB" -> 1500. Null when it is not a valid amount (at least 1,000, steps of 50). */
export function parseCollectAmount(text: string): number | null {
  const cleaned = text.toLowerCase().replace(/,/g, "").replace(/etb|birr|ብር/g, "").trim();
  if (!/^\d{3,9}$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (n < 1000 || n > 10_000_000 || n % 50 !== 0) return null;
  return n;
}
