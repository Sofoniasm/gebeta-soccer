/**
 * Normalise an Ethiopian mobile number to +251XXXXXXXXX.
 * Accepts: 0911223344, 911223344, 251911223344, +251 911 22 33 44,
 * and Safaricom 07… numbers. Returns null if it is not a valid mobile.
 */
export function normalizeEthiopianPhone(input: string): string | null {
  const digits = input.replace(/[^\d]/g, "");
  let local: string;

  if (digits.startsWith("251") && digits.length === 12) local = digits.slice(3);
  else if (digits.startsWith("0") && digits.length === 10) local = digits.slice(1);
  else if (digits.length === 9) local = digits;
  else return null;

  // Ethio telecom mobiles start with 9, Safaricom with 7.
  if (!/^[79]\d{8}$/.test(local)) return null;
  return `+251${local}`;
}

/**
 * Ethiopian mobile (any local way of typing it) OR an international number written with its country code
 * ("+44 7700 900123" or "0044 7700 900123"). Returns "+<digits>" or null. An international number needs
 * the "+" (or 00) so it can never be mistaken for a username or a local Ethiopian number.
 */
export function normalizePhone(input: string): string | null {
  const eth = normalizeEthiopianPhone(input);
  if (eth) return eth;
  const t = input.trim();
  let digits: string;
  if (t.startsWith("+")) digits = t.slice(1).replace(/\D/g, "");
  else if (t.startsWith("00")) digits = t.slice(2).replace(/\D/g, "");
  else return null;
  if (!/^[1-9]\d{7,14}$/.test(digits)) return null;
  if (digits.startsWith("251")) return null; // an Ethiopian number must be a valid Ethiopian mobile
  return `+${digits}`;
}

/**
 * A phone number as Telegram gives it in a shared contact: international digits WITHOUT the "+"
 * ("393513007601", "251911223344"). The person shared their own number, so it is read as international.
 */
export function normalizeTelegramContactPhone(input: string): string | null {
  const digits = String(input ?? "").replace(/\D/g, "");
  return digits ? normalizePhone(`+${digits}`) : null;
}
