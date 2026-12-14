import { createClient } from "@/lib/supabase/server";
import { getFormats } from "@/lib/i18n-server";
import { loadSlipCard, slipCardResponse } from "@/lib/slip-card-data";

export const dynamic = "force-dynamic";

/** The share picture of ONE OF YOUR OWN slips (row security: you can only read your own). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const slipId = Number((await params).id);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !Number.isInteger(slipId)) return new Response("Not found", { status: 404 });
  const { data: slip } = await supabase.from("slips").select("id").eq("id", slipId).eq("user_id", user.id).maybeSingle();
  if (!slip) return new Response("Not found", { status: 404 });

  const { formatEtb } = await getFormats();
  const card = await loadSlipCard(supabase, slipId, { money: (etb) => formatEtb(etb).replace("ብር", "ETB") });
  return card ? slipCardResponse(card) : new Response("Not found", { status: 404 });
}
