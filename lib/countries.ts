/**
 * Countries for the sign-up choice and the blocked-countries list: ISO code, name, calling code.
 * Not every country is listed; "Other" is not offered because a country we cannot name cannot be checked.
 */
export const COUNTRIES: readonly { code: string; name: string; dial: string }[] = [
  { code: "AE", name: "United Arab Emirates", dial: "971" }, { code: "AT", name: "Austria", dial: "43" },
  { code: "AU", name: "Australia", dial: "61" }, { code: "BE", name: "Belgium", dial: "32" },
  { code: "BH", name: "Bahrain", dial: "973" }, { code: "BR", name: "Brazil", dial: "55" },
  { code: "CA", name: "Canada", dial: "1" }, { code: "CH", name: "Switzerland", dial: "41" },
  { code: "CN", name: "China", dial: "86" }, { code: "CU", name: "Cuba", dial: "53" },
  { code: "DE", name: "Germany", dial: "49" }, { code: "DJ", name: "Djibouti", dial: "253" },
  { code: "DK", name: "Denmark", dial: "45" }, { code: "EG", name: "Egypt", dial: "20" },
  { code: "ER", name: "Eritrea", dial: "291" }, { code: "ES", name: "Spain", dial: "34" },
  { code: "FI", name: "Finland", dial: "358" }, { code: "FR", name: "France", dial: "33" },
  { code: "GB", name: "United Kingdom", dial: "44" }, { code: "GH", name: "Ghana", dial: "233" },
  { code: "GR", name: "Greece", dial: "30" }, { code: "IE", name: "Ireland", dial: "353" },
  { code: "IL", name: "Israel", dial: "972" }, { code: "IN", name: "India", dial: "91" },
  { code: "IQ", name: "Iraq", dial: "964" }, { code: "IR", name: "Iran", dial: "98" },
  { code: "IT", name: "Italy", dial: "39" }, { code: "JO", name: "Jordan", dial: "962" },
  { code: "JP", name: "Japan", dial: "81" }, { code: "KE", name: "Kenya", dial: "254" },
  { code: "KP", name: "North Korea", dial: "850" }, { code: "KR", name: "South Korea", dial: "82" },
  { code: "KW", name: "Kuwait", dial: "965" }, { code: "LB", name: "Lebanon", dial: "961" },
  { code: "MX", name: "Mexico", dial: "52" }, { code: "MY", name: "Malaysia", dial: "60" },
  { code: "NG", name: "Nigeria", dial: "234" }, { code: "NL", name: "Netherlands", dial: "31" },
  { code: "NO", name: "Norway", dial: "47" }, { code: "NZ", name: "New Zealand", dial: "64" },
  { code: "OM", name: "Oman", dial: "968" }, { code: "PK", name: "Pakistan", dial: "92" },
  { code: "PL", name: "Poland", dial: "48" }, { code: "PT", name: "Portugal", dial: "351" },
  { code: "QA", name: "Qatar", dial: "974" }, { code: "RU", name: "Russia", dial: "7" },
  { code: "RW", name: "Rwanda", dial: "250" }, { code: "SA", name: "Saudi Arabia", dial: "966" },
  { code: "SD", name: "Sudan", dial: "249" }, { code: "SE", name: "Sweden", dial: "46" },
  { code: "SG", name: "Singapore", dial: "65" }, { code: "SO", name: "Somalia", dial: "252" },
  { code: "SS", name: "South Sudan", dial: "211" }, { code: "SY", name: "Syria", dial: "963" },
  { code: "TR", name: "Türkiye", dial: "90" }, { code: "TZ", name: "Tanzania", dial: "255" },
  { code: "UG", name: "Uganda", dial: "256" }, { code: "US", name: "United States", dial: "1" },
  { code: "ZA", name: "South Africa", dial: "27" }, { code: "ZM", name: "Zambia", dial: "260" },
  { code: "ZW", name: "Zimbabwe", dial: "263" },
];

/**
 * Where we do not offer the abroad market until a lawyer has said it is allowed: sanctioned countries and
 * places where running paid prediction games needs a licence. The admin edits this list in Admin → Site.
 */
export const DEFAULT_BLOCKED_COUNTRIES: readonly string[] = ["US", "GB", "FR", "AU", "NL", "SG", "KP", "IR", "SY", "CU"];

export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;

/** "us, gb ; FR" → ["US","GB","FR"] (only known codes, no repeats). */
export function parseCountryList(text: string): string[] {
  const known = new Set(COUNTRIES.map((c) => c.code));
  return [...new Set(text.toUpperCase().split(/[^A-Z]+/).filter((c) => known.has(c)))];
}

/** Is this phone number (+<country code>…) from a blocked country? A shared code (+1) is blocked if any country using it is. */
export function phoneIsBlocked(phone: string, blocked: readonly string[]): boolean {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return false;
  const hit = COUNTRIES.filter((c) => digits.startsWith(c.dial)).sort((a, b) => b.dial.length - a.dial.length);
  if (hit.length === 0) return false;
  const best = hit[0].dial.length;
  return hit.filter((c) => c.dial.length === best).some((c) => blocked.includes(c.code));
}

/** The country a phone number (+<country code>…) belongs to, or null when we do not offer that country. A shared code (+1) gives the first listed country. */
export function countryForPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  const hit = COUNTRIES.filter((c) => digits.startsWith(c.dial)).sort((a, b) => b.dial.length - a.dial.length);
  return hit[0]?.code ?? null;
}
