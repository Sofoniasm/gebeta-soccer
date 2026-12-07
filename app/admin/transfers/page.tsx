import Link from "next/link";
import { requireAdminId } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { AppShell } from "@/components/AppShell";
import { formatKickoff } from "@/lib/format";
import { formatUnits } from "@/lib/money";

export const metadata = { title: "Transfers · Admin · GebetaSoccer" };
export const dynamic = "force-dynamic";

type Player = { username: string; phone_number: string | null } | null;
type Row = { id: number; units: number; created_at: string; from_user: string; to_user: string; sender: Player; receiver: Player };

export default async function AdminTransfersPage() {
  await requireAdminId("/admin/transfers");
  const { data, error } = await createAdminClient()
    .from("transfers")
    .select("id, units, created_at, from_user, to_user, sender:profiles!transfers_from_user_fkey(username, phone_number), receiver:profiles!transfers_to_user_fkey(username, phone_number)")
    .order("created_at", { ascending: false })
    .limit(500);
  const rows = (data ?? []) as unknown as Row[];

  const player = (id: string, p: Player) => (
    <Link href={`/admin/players/${id}`} className="block hover:text-lilac">
      <span className="font-semibold">{p?.username ?? "?"}</span>
      <span className="block text-xs text-mist">{p?.phone_number ?? ""}</span>
    </Link>
  );

  return (
    <AppShell title="Transfers" next="/admin/transfers">
      <section className="rounded-[2rem] border border-white/5 bg-card/60 p-6">
        <h2 className="mb-1 text-lg font-extrabold">Units sent between players</h2>
        <p className="mb-4 text-sm text-mist">The latest 500. Cash between the players happens outside the app.</p>
        {error ? (
          <p className="text-sm text-rose-200">Could not load. Run the 0070 SQL in Supabase first.</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-mist">No transfers yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[32rem] text-left text-sm">
              <thead className="text-[10px] uppercase tracking-widest text-mist">
                <tr><th className="py-2">When</th><th>From</th><th>To</th><th>Amount</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-white/5">
                    <td className="py-2.5 pr-3 text-xs text-mist">{formatKickoff(r.created_at)}</td>
                    <td className="pr-3">{player(r.from_user, r.sender)}</td>
                    <td className="pr-3">{player(r.to_user, r.receiver)}</td>
                    <td className="font-bold">{formatUnits(Number(r.units))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
