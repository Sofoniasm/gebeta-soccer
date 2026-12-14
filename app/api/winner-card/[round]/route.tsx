import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFormats } from "@/lib/i18n-server";
import { loadSlipCard, slipCardResponse } from "@/lib/slip-card-data";
import { winningSlipIds } from "@/lib/result-pictures";

export const dynamic = "force-dynamic";

/** The winner's picture for a settled round, for the people who played that round. */
export async function GET(_req: Request, { params }: { params: Promise<{ round: string }> }) {
  const roundId = Number((await params).round);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !Number.isInteger(roundId)) return new Response("Not found", { status: 404 });
  const [{ data: entry }, { data: round }] = await Promise.all([
    supabase.from("round_entries").select("round_id").eq("round_id", roundId).eq("user_id", user.id).maybeSingle(),
    supabase.from("rounds").select("status").eq("id", roundId).maybeSingle(),
  ]);
  if (!entry || round?.status !== "settled") return new Response("Not found", { status: 404 });

  const admin = createAdminClient();
  const [slipId] = await winningSlipIds(admin, roundId);
  if (!slipId) return new Response("Not found", { status: 404 });
  const { formatEtb } = await getFormats();
  const card = await loadSlipCard(admin, slipId, { winner: true, money: (etb) => formatEtb(etb).replace("ብር", "ETB") });
  return card ? slipCardResponse(card) : new Response("Not found", { status: 404 });
}
