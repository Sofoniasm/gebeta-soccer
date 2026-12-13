/**
 * Mirror the public Telegram channel posts to the Gebeta Soccer Facebook Page.
 * Plain fetch + process.env only (no host-specific code), so it moves with the app.
 *
 * Env: FACEBOOK_PAGE_TOKEN (never NEXT_PUBLIC_), optional FACEBOOK_GRAPH_VERSION.
 * The Page token identifies the Page itself, so posts go to /me/feed and no Page id is needed.
 */

const MEDALS = "🥇🥈🥉🏅";

export const facebookEnabled = () => Boolean(process.env.FACEBOOK_PAGE_TOKEN?.trim());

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
 * Check the token without posting anything. A Page token's /me is the Page itself and has a
 * "category"; a personal token's /me is a person (no category), which must never be used to post.
 */
export async function checkFacebookPage(): Promise<{ ok: boolean; message: string }> {
  if (!facebookEnabled()) return { ok: false, message: "FACEBOOK_PAGE_TOKEN is not set." };
  try {
    const version = process.env.FACEBOOK_GRAPH_VERSION?.trim() || "v21.0";
    const res = await fetch(`https://graph.facebook.com/${version}/me?fields=id,name,category`, {
      headers: { Authorization: `Bearer ${process.env.FACEBOOK_PAGE_TOKEN!.trim()}` },
      cache: "no-store",
    });
    const json = (await res.json()) as { id?: string; name?: string; category?: string; error?: { message?: string } };
    if (!res.ok || !json.id) return { ok: false, message: json.error?.message ?? `HTTP ${res.status}` };
    if (!json.category) {
      return { ok: false, message: `The token belongs to a person ("${json.name}"), not to a Page. Use the Page access_token (choose the Page in the Explorer's User or Page list).` };
    }
    return { ok: true, message: `Token works. It posts as the Page "${json.name}".` };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
}

export type FacebookResult = { ok: boolean; skipped?: boolean; description?: string; id?: string };

/** Post to the Page feed. Never throws; returns { ok: false, skipped: true } when not configured. */
export async function postToFacebookPage(html: string, link?: string): Promise<FacebookResult> {
  if (!facebookEnabled()) return { ok: false, skipped: true };
  try {
    // Never post with a personal token: /me/feed would publish on the owner's own profile.
    const check = await checkFacebookPage();
    if (!check.ok) return { ok: false, description: check.message };
    const version = process.env.FACEBOOK_GRAPH_VERSION?.trim() || "v21.0";
    const body = new URLSearchParams({ message: facebookText(html), access_token: process.env.FACEBOOK_PAGE_TOKEN!.trim() });
    if (link) body.set("link", link);
    const res = await fetch(`https://graph.facebook.com/${version}/me/feed`, {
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
