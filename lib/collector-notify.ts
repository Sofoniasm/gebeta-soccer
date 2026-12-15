import { createAdminClient } from "@/lib/supabase/admin";
import { sendApplicationCard, sendBatchCard } from "@/lib/bot-admin";

/** Tell every admin that a collector sent a deposit batch (website or bot). Never throws: the batch is already saved. */
export async function notifyAdminsOfBatch(batchId: number, collectorId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const [{ data: who }, { data: lines }, { data: admins }] = await Promise.all([
      admin.from("profiles").select("username").eq("id", collectorId).maybeSingle(),
      admin.from("deposit_batch_lines").select("units").eq("batch_id", batchId),
      admin.from("profiles").select("id").eq("is_admin", true),
    ]);
    const units = ((lines ?? []) as { units: number }[]).reduce((a, l) => a + Number(l.units), 0);
    const n = (lines ?? []).length;
    const rows = ((admins ?? []) as { id: string }[]).map((a) => ({
      user_id: a.id,
      kind: "admin",
      title: "💵 Deposit batch to approve",
      body: `${who?.username ?? "A collector"} sent batch #${batchId}: ${(units * 200).toLocaleString("en-US")} ETB for ${n} player${n === 1 ? "" : "s"}. Check the money arrived, then approve it in Collectors.`,
      link: "/admin/batches",
      push: false, // the Telegram card below has the buttons
    }));
    if (rows.length) await admin.from("notifications").insert(rows);
    await sendBatchCard(batchId);
  } catch (e) {
    console.error("batch notify:", (e as Error).message);
  }
}

/** Tell every admin that someone applied to become a sales person. */
export async function notifyAdminsOfApplication(userId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const [{ data: who }, { data: admins }] = await Promise.all([
      admin.from("profiles").select("username, phone_number").eq("id", userId).maybeSingle(),
      admin.from("profiles").select("id").eq("is_admin", true),
    ]);
    const rows = ((admins ?? []) as { id: string }[]).map((a) => ({
      user_id: a.id,
      kind: "admin",
      title: "🤝 New sales person application",
      body: `${who?.username ?? "A player"}${who?.phone_number ? ` (${who.phone_number})` : ""} wants to become a sales person. Approve or refuse in Collectors.`,
      link: "/admin/batches",
      push: false, // the Telegram card below has the buttons
    }));
    if (rows.length) await admin.from("notifications").insert(rows);
    await sendApplicationCard(userId);
  } catch (e) {
    console.error("application notify:", (e as Error).message);
  }
}
