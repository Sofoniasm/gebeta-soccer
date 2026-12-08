import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordVisit } from "@/lib/visits";

export const dynamic = "force-dynamic";

/** The browser says "I am here" once a day (components/VisitBeacon.tsx). */
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (/bot|crawl|spider|preview|headless/i.test(req.headers.get("user-agent") ?? "")) return done;
  const body = (await req.json().catch(() => null)) as { id?: unknown; source?: unknown } | null;
  const id = typeof body?.id === "string" && /^[0-9a-f-]{36}$/.test(body.id) ? body.id : null;
  const source = body?.source === "miniapp" ? "miniapp" : body?.source === "web" ? "web" : null;
  if (!id || !source) return new NextResponse(null, { status: 400 });
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();
  await recordVisit(source, id, user?.id ?? null);
  return done;
}
