/** A winner's phone as shown to other players: enough to recognise, not enough to call. 0911••••23. Pure. */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  let p = phone.replace(/[^\d+]/g, "");
  if (p.startsWith("+251")) p = "0" + p.slice(4);
  else if (p.startsWith("251") && p.length === 12) p = "0" + p.slice(3);
  if (p.length < 8) return "";
  const head = p.startsWith("+") ? 5 : 4;
  return `${p.slice(0, head)}${"•".repeat(Math.max(4, p.length - head - 2))}${p.slice(-2)}`;
}
