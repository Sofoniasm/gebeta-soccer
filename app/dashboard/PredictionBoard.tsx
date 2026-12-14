"use client";

import { ShareSlip } from "@/components/ShareSlip";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { placeSlip, updateSlip, type ActionResult } from "./actions";
import { calculateMatchPoints } from "@/lib/scoring";
import type { MatchRow } from "@/lib/rounds";
import { Banner, primaryButtonClass } from "@/components/ui";
import { CheckIcon, ClockIcon, LockIcon, SpinnerIcon } from "@/components/icons";
import { FormBar } from "@/components/FormBar";
import { ScoreStepper } from "@/components/ScoreStepper";
import { useBottomBar } from "@/components/useBottomBar";
import { CrowdLine } from "@/components/CrowdLine";
import { useT, useFormats } from "@/components/LangProvider";
import type { CrowdMap } from "@/lib/crowd";
import { MAX_ROUND_MATCHES, MIN_ROUND_MATCHES } from "@/lib/round-slots";
import type { Chances, FormMap } from "@/lib/form";

export interface SlipData {
  id: number;
  slip_no: number;
  picks: Record<number, { home: number; away: number; points: number | null }>;
}

interface Props {
  roundId: number;
  bettable: boolean; // round open and before the first kickoff
  entryFeeUnits: number;
  entryFeeLabel: string;
  /** A free round: one slip, nothing to pay. */
  free?: boolean;
  /** The player's invite link, shown on the share picture. */
  inviteUrl: string;
  balanceUnits: number;
  matches: MatchRow[];
  slips: SlipData[];
  /** Last 5 results per team name. */
  form?: FormMap;
  /** Premium only: rough result chances per match id. */
  chances?: Record<number, Chances>;
  /** How other players picked each match (split hidden before kickoff unless Premium). */
  crowd?: CrowdMap;
  /** Opened from a "Play" button: start on a fresh slip (even if slips exist) and scroll to the games. */
  startNew?: boolean;
}

type Draft = Record<number, { home: string; away: string }>;
const NEW = "new" as const;

function Crest({ src, name }: { src: string | null; name: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className="h-9 w-9 object-contain" loading="lazy" />
  ) : (
    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xs font-bold">{name.slice(0, 2).toUpperCase()}</div>
  );
}


const draftFrom = (matches: MatchRow[], slip?: SlipData): Draft => {
  const d: Draft = {};
  for (const m of matches) {
    const p = slip?.picks[m.id];
    d[m.id] = { home: p ? String(p.home) : "", away: p ? String(p.away) : "" };
  }
  return d;
};

/**
 * The betting slip: 5 to 10 matches (the round's own number), one score each. A player can place several
 * slips (each paid separately) and edit them for free until the first kickoff.
 */
export default function PredictionBoard({ roundId, bettable, entryFeeUnits, entryFeeLabel, balanceUnits, matches, slips, form = {}, chances, crowd = {}, startNew = false, free = false, inviteUrl }: Props) {
  const { formatKickoff } = useFormats();
  const router = useRouter();
  const tr = useT();
  const [selected, setSelected] = useState<number | typeof NEW>(startNew && bettable && !(free && slips.length) ? NEW : slips.length ? slips[0].id : NEW);

  // Arriving from a Play button (channel or Telegram): take the player to the games.
  useEffect(() => {
    if (!startNew) return;
    const t = setTimeout(() => document.getElementById("slip")?.scrollIntoView({ block: "start" }), 150);
    return () => clearTimeout(t);
  }, [startNew]);
  const slip = useMemo(() => slips.find((s) => s.id === selected), [slips, selected]);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(matches, slip));
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();

  // switching slips (or a saved change to this slip) loads that slip's scores.
  // Keyed on content, not on object identity, so the 30 s live refresh never wipes what you are typing.
  const slipKey = slip ? `${slip.id}:${JSON.stringify(slip.picks)}` : "new";
  const matchKey = matches.map((m) => m.id).join(",");
  useEffect(() => {
    setDraft(draftFrom(matches, slip));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, slipKey, matchKey]);

  // re-render every 15 s so the slip locks at the first kickoff without a refresh
  const [, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);
  const firstKickoff = Math.min(...matches.filter((m) => !["postponed", "cancelled"].includes(m.status)).map((m) => new Date(m.kickoff_at).getTime()));
  const open = bettable && Date.now() < firstKickoff;

  const picked = matches.filter((m) => draft[m.id]?.home !== "" && draft[m.id]?.away !== "").length;
  const complete = picked === matches.length && matches.length >= MIN_ROUND_MATCHES && matches.length <= MAX_ROUND_MATCHES;
  // The Place bet / Save bar works for every round size (5 to 10 matches), not only 10.
  const roundSizeOk = matches.length >= MIN_ROUND_MATCHES && matches.length <= MAX_ROUND_MATCHES;
  const showBar = open && (selected === NEW || !!slip) && roundSizeOk;
  useBottomBar(showBar);
  const changed = slip
    ? matches.some((m) => {
        const p = slip.picks[m.id];
        return !p || String(p.home) !== draft[m.id]?.home || String(p.away) !== draft[m.id]?.away;
      })
    : picked > 0;
  const canAfford = balanceUnits >= entryFeeUnits;

  function update(id: number, side: "home" | "away", v: string) {
    setDraft((prev) => ({ ...prev, [id]: { ...prev[id], [side]: v } }));
    setResult(null);
  }
  const picks = () => matches.map((m) => ({ matchId: m.id, home: Number(draft[m.id].home), away: Number(draft[m.id].away) }));

  function onPlace() {
    startTransition(async () => {
      const r = await placeSlip(roundId, picks());
      setResult(r);
      if (r.ok) router.refresh();
    });
  }
  function onSave() {
    if (!slip) return;
    startTransition(async () => {
      const r = await updateSlip(slip.id, picks());
      setResult(r);
      if (r.ok) router.refresh();
    });
  }
  function copyFrom(s: SlipData) {
    setDraft(draftFrom(matches, s));
    setResult(null);
  }

  // after a new slip is placed, jump to it
  useEffect(() => {
    if (result?.ok && result.slipNo) {
      const placed = slips.find((s) => s.slip_no === result.slipNo);
      if (placed) setSelected(placed.id);
    }
  }, [slips, result]);

  const total = slip ? Object.values(slip.picks).reduce((s, p) => s + Number(p.points ?? 0), 0) : 0;

  return (
    <div className="space-y-4 pb-28">
      {/* Slip tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {slips.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelected(s.id)}
            className={`rounded-full px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
              selected === s.id ? "bg-lilac text-ink" : "border border-white/15 text-mist hover:text-white"
            }`}
          >
            🎟️ {tr("Slip #{n}", { n: s.slip_no })}
          </button>
        ))}
        {open && !(free && slips.length > 0) && (
          <button
            onClick={() => setSelected(NEW)}
            className={`rounded-full px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition ${
              selected === NEW ? "bg-emerald-300 text-ink" : "border border-dashed border-emerald-300/50 text-emerald-200 hover:bg-emerald-300/10"
            }`}
          >
            + {tr(slips.length ? "New slip" : "Your first slip")}
          </button>
        )}
      </div>

      {selected === NEW && open && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/5 p-4 text-sm">
          <p className="text-mist">
            {free
              ? tr("Fill in all {n} scores, then send your free slip. You can edit it until the first kickoff. One slip per player.", { n: matches.length })
              : tr("Fill in all {n} scores, then place your bet for {fee}. You can edit it free until the first kickoff. No refunds once placed.", { n: matches.length, fee: entryFeeLabel })}
            {slips.length > 0 && ` ${tr("Tip: use different scores from your other slips.")}`}
          </p>
          {slips.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {slips.map((s) => (
                <button key={s.id} onClick={() => copyFrom(s)} className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-bold text-mist hover:text-white">
                  {tr("Copy Slip #{n}", { n: s.slip_no })}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {open && !free && slips.length > 0 && selected !== NEW && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-300/20 bg-emerald-300/5 p-4 text-sm">
          <p className="text-mist">
            💡 <b className="text-white">{tr("More slips, more chances.")}</b>{" "}
            {tr("Each slip is its own bet with its own scores, so several different slips cover more results. Each costs {fee}, and nothing is guaranteed.", { fee: entryFeeLabel })}
          </p>
          <button onClick={() => setSelected(NEW)} className="shrink-0 rounded-full bg-emerald-300 px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-ink hover:brightness-110">
            + {tr("Add another slip")}
          </button>
        </div>
      )}

      {slip && <ShareSlip slipId={slip.id} inviteUrl={inviteUrl} />}

      {result && <Banner kind={result.ok ? "success" : "error"}>{result.ok && result.slipNo ? tr("Slip #{n} placed! You can still edit it for free until the first kickoff.", { n: result.slipNo }) : tr(result.message)}</Banner>}

      {(matches.length < MIN_ROUND_MATCHES || matches.length > MAX_ROUND_MATCHES) && <p className="rounded-2xl border border-white/10 p-6 text-center text-mist">{tr("The matches for this round will appear soon.")}</p>}

      {!open && slips.length === 0 && (
        <p className="rounded-2xl border border-white/10 p-6 text-center text-mist">
          <LockIcon size={16} className="mr-1 inline" /> {tr("Betting for this round is closed.")}
        </p>
      )}

      {(selected === NEW ? open : !!slip) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {matches.map((m, i) => {
            const finished = m.status === "finished" && m.actual_home_score !== null && m.actual_away_score !== null;
            const p = slip?.picks[m.id];
            const points =
              p?.points ?? (finished && p ? calculateMatchPoints(p.home, p.away, m.actual_home_score!, m.actual_away_score!) : null);
            const filled = draft[m.id]?.home !== "" && draft[m.id]?.away !== "";
            return (
              <div key={m.id} className={`rounded-3xl border p-4 transition ${filled ? "border-lilac/25 bg-card/70" : "border-white/[0.06] bg-card/50"}`}>
                <div className="mb-3 flex items-center justify-between text-xs text-mist">
                  <span className="flex items-center gap-1.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/10 text-[10px] font-extrabold text-white">{i + 1}</span>
                    <ClockIcon size={14} /> {formatKickoff(m.kickoff_at)}
                  </span>
                  {m.status === "live" && <span className="rounded-full bg-rose-400/20 px-2 py-0.5 font-semibold text-rose-200">{tr("LIVE")}</span>}
                  {m.status === "postponed" && <span className="text-lilac-soft">{tr("Postponed")}</span>}
                  {!open && m.status === "scheduled" && (
                    <span className="flex items-center gap-1">
                      <LockIcon size={12} /> {tr("Locked")}
                    </span>
                  )}
                  {open && filled && <CheckIcon size={14} className="text-lilac" />}
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                    <Crest src={m.home_crest} name={m.home_team} />
                    <span className="w-full truncate text-sm font-semibold">{m.home_team}</span>
                    <FormBar team={m.home_team} form={form[m.home_team]} />
                  </div>
                  <div className="flex items-center gap-2">
                    <ScoreStepper label={`${m.home_team} score`} value={draft[m.id]?.home ?? ""} disabled={!open} onChange={(v) => update(m.id, "home", v)} />
                    <span className="text-mist/70">:</span>
                    <ScoreStepper label={`${m.away_team} score`} value={draft[m.id]?.away ?? ""} disabled={!open} onChange={(v) => update(m.id, "away", v)} />
                  </div>
                  <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
                    <Crest src={m.away_crest} name={m.away_team} />
                    <span className="w-full truncate text-sm font-semibold">{m.away_team}</span>
                    <FormBar team={m.away_team} form={form[m.away_team]} />
                  </div>
                </div>
                <CrowdLine crowd={crowd[m.id]} homeTeam={m.home_team} awayTeam={m.away_team} />
                {chances?.[m.id] && (
                  <p className="mt-2 text-center text-[11px] text-mist" title="Rough guide from each team's last 5 results and home advantage. Not a prediction.">
                    ⭐ {tr("Form guide:")} <b className="text-white">{m.home_team} {chances[m.id].home}%</b> · {tr("Draw")} {chances[m.id].draw}% ·{" "}
                    <b className="text-white">{m.away_team} {chances[m.id].away}%</b>
                  </p>
                )}

                {finished && (
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-black/30 px-3 py-2 text-sm">
                    <span className="text-mist">
                      {tr("Final:")} <b className="text-white">{m.actual_home_score} – {m.actual_away_score}</b>
                    </span>
                    {points !== null && (
                      <span className={`font-bold ${Number(points) >= 3 ? "text-lilac-soft" : Number(points) > 0 ? "text-lilac" : "text-mist/70"}`}>
                        {tr("+{n} pts", { n: Number(points) })}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {slip && !open && Object.values(slip.picks).some((p) => p.points !== null) && (
        <p className="pt-2 text-center text-sm text-mist">
          {tr("Slip #{n} total:", { n: slip.slip_no })} <b className="text-white">{tr("{n} pts", { n: total })}</b> {tr("(plus Slam Points)")}
        </p>
      )}

      {/* Betting slip bar */}
      {showBar && (
        <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 border-t border-white/10 bg-[#0a0b0c]/90 p-3 backdrop-blur-xl lg:bottom-0 lg:left-72 lg:p-4">
          <div className="mx-auto flex max-w-2xl items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lilac">{selected === NEW ? tr("New slip") : tr("Slip #{n}", { n: slip?.slip_no ?? "" })}</p>
              <p className="text-sm font-extrabold">
                {tr("{picked}/{total} picked", { picked, total: matches.length })}
                {selected === NEW && <span className="ml-1.5 text-xs font-bold text-mist">· {free ? tr("Free") : tr("costs {fee}", { fee: entryFeeLabel })}</span>}
                {selected !== NEW && changed && <span className="ml-1.5 text-xs font-bold text-amber-200">· {tr("unsaved changes")}</span>}
              </p>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className={`h-full rounded-full transition-all ${complete ? "bg-emerald-300" : "bg-lilac"}`} style={{ width: `${matches.length ? Math.round((picked / matches.length) * 100) : 0}%` }} />
              </div>
            </div>
            {selected === NEW ? (
              canAfford ? (
                <button onClick={onPlace} disabled={pending || !complete} className={`${primaryButtonClass.replace("w-full ", "")} shrink-0`}>
                  {pending && <SpinnerIcon size={18} />} {complete ? tr(free ? "Send free slip" : "Place bet") : tr("{n} to go", { n: matches.length - picked })}
                </button>
              ) : (
                <a href="/wallet" className={`${primaryButtonClass.replace("w-full ", "")} shrink-0`}>
                  {tr("Top up")}
                </a>
              )
            ) : (
              <button onClick={onSave} disabled={pending || !changed || !complete} className={`${primaryButtonClass.replace("w-full ", "")} shrink-0`}>
                {pending && <SpinnerIcon size={18} />} {tr(changed ? "Save changes" : "Saved ✓")}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
