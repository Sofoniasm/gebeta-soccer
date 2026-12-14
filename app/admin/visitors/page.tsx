import { requireAdminId } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { AppShell } from "@/components/AppShell";

export const metadata = { title: "Visitors · Admin · GebetaSoccer" };
export const dynamic = "force-dynamic";

type Source = "web" | "miniapp" | "bot";
type Report = {
  since: string | null;
  visitors: Record<Source, Record<"today" | "week" | "month" | "all", number>>;
  days: ({ day: string } & Record<Source, number>)[];
  joined: { registered: number; today: number; week: number; confirmed: number; telegram: number; played: number; unfinished_bot_signups: number; stopped_at_age?: number; stopped_at_phone?: number };
  came_from?: { name: string; n: number }[];
  places?: { name: string; n: number }[];
  players?: { username: string; source: Source; place: string | null; seen: string }[];
};

const PLACES: [Source, string][] = [
  ["web", "Website"],
  ["miniapp", "Telegram Mini App"],
  ["bot", "Telegram bot"],
];

export default async function AdminVisitorsPage() {
  await requireAdminId("/admin/visitors");
  const { data, error } = await createAdminClient().rpc("admin_visitor_report");
  const report = data as Report | null;
  const card = "rounded-[2rem] border border-white/5 bg-card/60 p-6";
  const th = "py-2 pr-3";

  if (error || !report) {
    return (
      <AppShell title="Visitors" next="/admin/visitors">
        <p className={`${card} text-sm text-rose-200`}>Could not load. Run the 0071 SQL in Supabase first.</p>
      </AppShell>
    );
  }
  const j = report.joined;
  const steps: [string, number, string][] = [
    ["Registered", j.registered, `+${j.today} today · +${j.week} in 7 days`],
    ["Phone confirmed", j.confirmed, "can log in and play"],
    ["Telegram connected", j.telegram, "get bot messages"],
    ["Paid to play", j.played, "joined at least one game"],
    ["Stopped half-way in the bot", j.unfinished_bot_signups, j.stopped_at_age === undefined ? "started signing up, not finished" : `${j.stopped_at_age} at date of birth · ${j.stopped_at_phone} at phone number`],
  ];

  return (
    <AppShell title="Visitors" next="/admin/visitors">
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {steps.map(([label, value, sub]) => (
          <div key={label} className="rounded-3xl border border-white/5 bg-card/60 p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-lilac">{label}</p>
            <p className="mt-1 text-2xl font-extrabold">{value.toLocaleString("en-US")}</p>
            <p className="mt-0.5 text-xs text-mist">{sub}</p>
          </div>
        ))}
      </div>

      <section className={card}>
        <h2 className="text-lg font-extrabold">Different people who came</h2>
        <p className="mb-3 mt-1 text-sm text-mist">
          {report.since ? `Counted since ${report.since}.` : "Nothing counted yet."} Visits before that were not recorded. One person on a phone and a computer counts twice. Admins who are logged in are left out.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-[10px] uppercase tracking-widest text-mist">
              <tr><th className={th}>Where</th><th className={th}>Today</th><th className={th}>7 days</th><th className={th}>30 days</th><th className={th}>All</th></tr>
            </thead>
            <tbody>
              {PLACES.map(([key, label]) => (
                <tr key={key} className="border-t border-white/5">
                  <td className="py-2.5 pr-3 font-semibold">{label}</td>
                  {(["today", "week", "month", "all"] as const).map((p) => (
                    <td key={p} className="pr-3 font-bold">{report.visitors[key][p]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {([
          ["How they found us", "Last 30 days, website and Mini App. Put ?from=tiktok at the end of the link in your TikTok bio to count TikTok surely.", report.came_from],
          ["Where they are", "Last 30 days, from the internet connection. City is approximate.", report.places],
        ] as const).map(([title, note, rows]) => (
          <section key={title} className={card}>
            <h2 className="text-lg font-extrabold">{title}</h2>
            <p className="mb-3 mt-1 text-sm text-mist">{note}</p>
            {rows?.length ? (
              <ul className="max-h-96 overflow-y-auto pr-1 text-sm">
                {rows.map((r) => (
                  <li key={r.name} className="flex justify-between gap-3 border-t border-white/5 py-2">
                    <span className="min-w-0 break-words font-semibold">{r.name}</span>
                    <span className="font-bold">{r.n}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-mist">{rows ? "Nothing counted yet." : "Run the 0072 SQL in Supabase to see this."}</p>
            )}
          </section>
        ))}
      </div>

      <section className={`${card} mt-5`}>
        <h2 className="text-lg font-extrabold">Players who came</h2>
        <p className="mb-3 mt-1 text-sm text-mist">Logged-in players in the last 30 days, newest first. Time is Ethiopian, for their first page that day. City is approximate: it is where their internet provider connects.</p>
        {report.players?.length ? (
          <div className="max-h-96 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[10px] uppercase tracking-widest text-mist">
                <tr><th className={th}>Player</th><th className={th}>Last seen</th><th className={th}>Where</th><th className={th}>City</th></tr>
              </thead>
              <tbody>
                {report.players.map((p) => (
                  <tr key={p.username} className="border-t border-white/5">
                    <td className="py-2 pr-3 font-semibold">{p.username}</td>
                    <td className="pr-3 text-mist">{p.seen}</td>
                    <td className="pr-3">{PLACES.find(([key]) => key === p.source)?.[1] ?? p.source}</td>
                    <td className="pr-3">{p.place ?? "unknown"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-mist">{report.players ? "No logged-in players counted yet." : "Run the 0090 SQL in Supabase to see this."}</p>
        )}
      </section>

      {report.days.length > 0 && (
        <section className={`${card} mt-5`}>
          <h2 className="mb-3 text-lg font-extrabold">Day by day</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-[10px] uppercase tracking-widest text-mist">
                <tr><th className={th}>Day</th>{PLACES.map(([key, label]) => <th key={key} className={th}>{label}</th>)}</tr>
              </thead>
              <tbody>
                {report.days.map((d) => (
                  <tr key={d.day} className="border-t border-white/5">
                    <td className="py-2 pr-3 text-mist">{d.day}</td>
                    {PLACES.map(([key]) => <td key={key} className="pr-3">{d[key]}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </AppShell>
  );
}
