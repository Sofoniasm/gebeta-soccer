/**
 * Once a day (inside the sync job): pay the held part of each collector's commission after 21 days,
 * or cancel it when more than 40% of the batch was taken out early. The database does the work
 * (release_collector_commissions, migrations 0081/0082); this tells each collector what happened.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { pushNotifications } from "@/lib/notify";

export interface CommissionItem {
  collector_id: string;
  batch_id: number;
  units: number;
  status: "released" | "cancelled";
  early_pct?: number;
  dropped?: number;
}

/** The two texts a collector gets. Pure, so a test can check them. */
export function commissionMessage(i: CommissionItem): { title: string; body: string } {
  const units = Number(i.units).toLocaleString("en-US");
  return i.status === "released"
    ? { title: "💰 Commission settled", body: `Batch #${i.batch_id}: you earned ${units} Units of commission as your players played.${i.dropped ? ` ${Number(i.dropped).toLocaleString("en-US")} Units were not earned because they did not play enough in 21 days.` : ""}` }
    : {
        title: "⚠️ Commission cancelled",
        body: `The ${units} Units not yet earned from batch #${i.batch_id} were cancelled: ${Math.round(i.early_pct ?? 0)}% of that batch was withdrawn early (the limit is 40%).`,
      };
}

export async function releaseCollectorCommissions(): Promise<{ released: number; cancelled: number }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("release_collector_commissions");
  if (error || !data) return { released: 0, cancelled: 0 }; // 0081/0082 not run yet
  const r = data as { released?: number; cancelled?: number; items?: CommissionItem[] };
  const rows = (r.items ?? []).map((i) => ({ user_id: i.collector_id, kind: "commission", ...commissionMessage(i), link: "/sales/collect" }));
  if (rows.length) {
    await admin.from("notifications").insert(rows);
    await pushNotifications();
  }
  return { released: Number(r.released ?? 0), cancelled: Number(r.cancelled ?? 0) };
}
