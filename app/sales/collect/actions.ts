"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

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
  // A photo of the Telebirr / CBE receipt is required, so the admin can match the payment.
  const { data: auth } = await supabase.auth.getUser();
  const { data: open } = await createAdminClient().from("deposit_batches").select("receipt_path").eq("collector_id", auth.user?.id ?? "").eq("status", "draft").maybeSingle();
  if (open && !open.receipt_path) return { ok: false, message: "Attach a photo of your payment receipt first." };
  const { data, error } = await supabase.rpc("collector_submit_batch", { p_reference: reference });
  if (error) return { ok: false, message: clean(error.message) };
  revalidatePath("/sales/collect");
  return { ok: true, message: `Batch #${data} sent. Send the money to the admin now. The players are credited once it is approved.` };
}

/** Attach the photo of the payment receipt to the open batch (private storage, one photo; a new one replaces it). */
export async function uploadReceipt(_prev: CollectState, formData: FormData): Promise<CollectState> {
  const file = formData.get("receipt");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo of the receipt." };
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { ok: false, message: "The receipt must be a photo (JPG, PNG or WebP)." };
  if (file.size > 6 * 1024 * 1024) return { ok: false, message: "The photo is too big. Please send one under 6 MB." };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, message: "Please log in first." };
  const admin = createAdminClient();
  const { data: draft } = await admin.from("deposit_batches").select("id").eq("collector_id", auth.user.id).eq("status", "draft").maybeSingle();
  if (!draft) return { ok: false, message: "Add at least one player first, then attach the receipt." };
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${draft.id}/${crypto.randomUUID()}.${ext}`;
  const { error: upErr } = await admin.storage.from("batch-receipts").upload(path, await file.arrayBuffer(), { contentType: file.type });
  if (upErr) return { ok: false, message: "Could not save the photo. Please try again." };
  await admin.from("deposit_batches").update({ receipt_path: path }).eq("id", draft.id);
  revalidatePath("/sales/collect");
  return { ok: true, message: "Receipt photo attached." };
}
