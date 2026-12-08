import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordVisit } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** The browser says "I am here" once a day (components/VisitBeacon.tsx). */
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (/bot|crawl|spider|preview|headless/i.test(req.headers.get("user-agent") ?? "")) return done;
  const body = (await req.json().catch(() => null)) as { id?: unknown; source?: unknown; from?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  const source = body?.source === "miniapp" ? "miniapp" : body?.source === "web" ? "web" : null;
  if (!id || !source) return new NextResponse(null, { status: 400 });
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  // Vercel adds the country and city the request came from. We never keep the IP address.
  const header = (name: string) => {
    const v = req.headers.get(name);
    if (!v) return null;
    try {
      return decodeURIComponent(v).slice(0, 60);
    } catch {
      return v.slice(0, 60);
    }
  };
  await recordVisit(source, id, user?.id ?? null, {
    country: header("x-vercel-ip-country"),
    city: header("x-vercel-ip-city"),
    cameFrom: typeof body?.from === "string" && /^[a-z0-9._-]{1,40}$/.test(body.from) ? body.from : null,
  });
  return done;
}
