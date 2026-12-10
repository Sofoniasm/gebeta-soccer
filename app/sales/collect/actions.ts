"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type CollectState = { ok?: boolean; message?: string } | undefined;

// The database raises plain-English messages; show them as they are.
const clean = (m: string) => m;

/** Add one player and amount to the collector's open batch. */
export async function addLine(_prev: CollectState, formData: FormData): Promise<CollectState> {
  const who = String(formData.get("who") ?? "").trim();
  const etb = Number(String(formData.get("etb") ?? "").replace(/,/g, ""));
  if (!who) return { ok: false, message: "Enter the player's phone number or username." };
  if (!Number.isFinite(etb)) return { ok: false, message: "Enter the amount in birr." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("collector_add_line", { p_who: who, p_etb: etb });
  if (error) {
    const m = error.message;
    if (/collector_add_line/.test(m) && /not exist|schema cache/i.test(m)) return { ok: false, message: "This is not switched on yet. Please try again later." };
    return { ok: false, message: clean(m) };
  }
  revalidatePath("/sales/collect");
  return { ok: true, message: `Added ${data} · ${etb.toLocaleString("en-US")} ETB.` };
}

export async function removeLine(formData: FormData) {
  const id = Number(formData.get("lineId"));
  if (!Number.isFinite(id)) return;
  const supabase = await createClient();
  await supabase.rpc("collector_remove_line", { p_line_id: id });
  revalidatePath("/sales/collect");
}

/** Send the open batch to the admin, with the Telebirr/CBE transaction number of the payment. */
export async function submitBatch(_prev: CollectState, formData: FormData): Promise<CollectState> {
  const reference = String(formData.get("reference") ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("collector_submit_batch", { p_reference: reference });
  if (error) return { ok: false, message: clean(error.message) };
  revalidatePath("/sales/collect");
  return { ok: true, message: `Batch #${data} sent. Send the money to the admin now. The players are credited once it is approved.` };
}
