/**
 * Mirror the public Telegram channel posts to the Gebeta Soccer Facebook Page.
 * Plain fetch + process.env only (no host-specific code), so it moves with the app.
 *
 * Env: FACEBOOK_PAGE_ID, FACEBOOK_PAGE_TOKEN (never NEXT_PUBLIC_), optional FACEBOOK_GRAPH_VERSION.
 */

const MEDALS = "🥇🥈🥉🏅";

export const facebookEnabled = () => Boolean(process.env.FACEBOOK_PAGE_ID?.trim() && process.env.FACEBOOK_PAGE_TOKEN?.trim());

/**
 * Turn a Telegram channel post (HTML) into Facebook text.
 * No money on Facebook: entry-fee and pool lines are dropped, winners keep medal + username only.
 */
export function facebookText(html: string): string {
  const plain = html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
  const lines: string[] = [];
  for (const raw of plain.split("\n")) {
    const line = raw.trimEnd();
    if (line.startsWith("🎟") || line.startsWith("💰")) continue;
    const medal = [...MEDALS].find((m) => line.startsWith(m));
    if (medal) {
      const name = line.slice(medal.length).trim().split(/[፦:]/)[0].trim();
      lines.push(`${medal} ${name}`);
      continue;
    }
    lines.push(line);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * Check the token without posting anything. With a Page token, /me is the Page itself,
 * so its id must equal FACEBOOK_PAGE_ID (a personal or wrong token returns a different id).
 */
export async function checkFacebookPage(): Promise<{ ok: boolean; message: string }> {
  if (!facebookEnabled()) return { ok: false, message: "FACEBOOK_PAGE_ID or FACEBOOK_PAGE_TOKEN is not set." };
  try {
    const version = process.env.FACEBOOK_GRAPH_VERSION?.trim() || "v21.0";
    const res = await fetch(`https://graph.facebook.com/${version}/me?fields=id,name`, {
      headers: { Authorization: `Bearer ${process.env.FACEBOOK_PAGE_TOKEN!.trim()}` },
      cache: "no-store",
    });
    const json = (await res.json()) as { id?: string; name?: string; error?: { message?: string } };
    if (!res.ok || !json.id) return { ok: false, message: json.error?.message ?? `HTTP ${res.status}` };
    if (json.id !== process.env.FACEBOOK_PAGE_ID!.trim()) {
      return { ok: false, message: `The token belongs to "${json.name}" (${json.id}), not to the Page. Use the Page access_token from me/accounts.` };
    }
    return { ok: true, message: `Token works. It posts as the Page "${json.name}".` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export type FacebookResult ={ ok: boolean; skipped?: boolean; description?: string; id?: string };

/** Post to the Page feed. Never throws; returns { ok: false, skipped: true } when not configured. */
export async function postToFacebookPage(html: string, link?: string): Promise<FacebookResult> {
  if (!facebookEnabled()) return { ok: false, skipped: true };
  try {
    const version = process.env.FACEBOOK_GRAPH_VERSION?.trim() || "v21.0";
    const body = new URLSearchParams({ message: facebookText(html), access_token: process.env.FACEBOOK_PAGE_TOKEN!.trim() });
    if (link) body.set("link", link);
    const res = await fetch(`https://graph.facebook.com/${version}/${process.env.FACEBOOK_PAGE_ID!.trim()}/feed`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      cache: "no-store",
    });
    const json = (await res.json()) as { id?: string; error?: { message?: string } };
    if (!res.ok || !json.id) return { ok: false, description: json.error?.message ?? `HTTP ${res.status}` };
    return { ok: true, id: json.id };
  } catch (e) {
    return { ok: false, description: (e as Error).message };
  }
}
