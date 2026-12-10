"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Crest, dayKeyOf, dayOf, timeOf } from "@/components/MatchLine";
import { Banner, inputClass } from "@/components/ui";
import { SpinnerIcon } from "@/components/icons";
import { ETB_PER_UNIT } from "@/lib/money";
import { CHALLENGE_FEE, CHALLENGE_MAX_MATCHES, challengePrizeUnits, etbToUnits, stakeError } from "@/lib/challenges";
import { createChallenge, inviteToChallenge } from "../actions";
import { MAX_INVITES_AT_ONCE, parseInvitePhones } from "@/lib/invites";
import { ScoreStepper } from "@/components/ScoreStepper";
import { useBottomBar } from "@/components/useBottomBar";
import { FormBar } from "@/components/FormBar";
import { CrowdLine } from "@/components/CrowdLine";
import type { FormMap } from "@/lib/form";
import type { CrowdMap } from "@/lib/crowd";
import { PropPicker, effectivePropPick } from "@/components/PropPicker";
import { PROP_INFO, PROP_KEYS, propsComplete, type PropKey, type PropPick } from "@/lib/challenge-props";
import { useT, useFormats, useLang } from "@/components/LangProvider";

export interface UpcomingMatch {
  id: number;
  home_team: string;
  away_team: string;
  home_crest: string | null;
  away_crest: string | null;
  competition: string | null;
  kickoff_at: string;
}

type Score = { home: string; away: string };

const QUICK_ETB = [200, 500, 1000, 2000, 5000, 10000];
const QUICK_USD = [5, 10, 25, 50, 100];
const MAX_OPTIONS: [string, number | null][] = [
  ["No limit", null],
  ["1 vs 1", 2],
  ["3", 3],
  ["4", 4],
  ["5", 5],
  ["10", 10],
  ["20", 20],
];


export function ChallengeBuilder({
  matches,
  balanceUnits,
  defaultTitle,
  phoneVerified,
  initialMatchId = null,
  form = {},
  crowd = {},
  usdRate,
}: {
  form?: FormMap;
  crowd?: CrowdMap;
  matches: UpcomingMatch[];
  balanceUnits: number;
  defaultTitle: string;
  phoneVerified: boolean;
  initialMatchId?: number | null;
  /** Set for abroad players: stakes are picked in dollars (USD per Unit). */
  usdRate?: number;
}) {
  const lang = useLang();
  const { etbLabel, unitsLabel } = useFormats();
  const router = useRouter();
  const tr = useT();
  const [step, setStep] = useState<1 | 2>(1);
  const [picked, setPicked] = useState<Record<number, Score>>(() =>
    initialMatchId && matches.some((m) => m.id === initialMatchId) ? { [initialMatchId]: { home: "", away: "" } } : {},
  );
  const [comp, setComp] = useState<string>("All");
  const [title, setTitle] = useState(defaultTitle);
  const usdMode = usdRate != null && usdRate > 0;
  const [stake, setStake] = useState(usdMode ? "10" : "1000");
  const [maxPlayers, setMaxPlayers] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteText, setInviteText] = useState("");
  const invite = parseInvitePhones(inviteText);
  const [pending, start] = useTransition();
  // Extra picks (+1 point each per match), chosen by the creator for everyone.
  const [props, setProps] = useState<PropKey[]>([]);
  const [extra, setExtra] = useState<Record<number, PropPick>>({});
  const effOf = (id: number) => effectivePropPick(extra[id] ?? {}, picked[id]?.home ?? "", picked[id]?.away ?? "");
  useBottomBar(phoneVerified);

  const comps = useMemo(() => ["All", ...Array.from(new Set(matches.map((m) => m.competition ?? "Other")))], [matches]);
  const shown = comp === "All" ? matches : matches.filter((m) => (m.competition ?? "Other") === comp);
  const byDay = useMemo(() => {
    const g = new Map<string, UpcomingMatch[]>();
    for (const m of shown) {
      const k = dayKeyOf(m.kickoff_at);
      g.set(k, [...(g.get(k) ?? []), m]);
    }
    return [...g.values()];
  }, [shown]);

  const ids = Object.keys(picked).map(Number);
  const count = ids.length;
  const scored = ids.filter((id) => picked[id].home !== "" && picked[id].away !== "" && propsComplete(props, effOf(id))).length;
  const allScored = count > 0 && scored === count;

  // Dollars -> Units (to the nearest quarter Unit) -> the ETB figure the server expects.
  const stakeEtb = usdMode ? (Math.round((Number(stake) / usdRate!) * 4) / 4) * ETB_PER_UNIT : Number(stake);
  const sErr = stake === "" ? "Enter a stake." : stakeError(stakeEtb);
  const stakeUnits = sErr ? 0 : etbToUnits(stakeEtb);
  const enough = stakeUnits <= balanceUnits;

  function toggle(id: number) {
    setError(null);
    setPicked((p) => {
      if (p[id]) {
        const next = { ...p };
        delete next[id];
        return next;
      }
      if (Object.keys(p).length >= CHALLENGE_MAX_MATCHES) {
        setError(`You can pick up to ${CHALLENGE_MAX_MATCHES} matches.`);
        return p;
      }
      return { ...p, [id]: { home: "", away: "" } };
    });
  }

  function submit() {
    setError(null);
    if (invite.bad.length > 0) {
      setError(`This does not look like an Ethiopian mobile number: ${invite.bad.join(", ")}`);
      return;
    }
    if (invite.phones.length > MAX_INVITES_AT_ONCE) {
      setError(`Invite up to ${MAX_INVITES_AT_ONCE} players here (you can invite more on the challenge page).`);
      return;
    }
    start(async () => {
      const r = await createChallenge({
        title,
        stakeEtb,
        maxPlayers,
        props,
        picks: ids.map((id) => ({ matchId: id, home: Number(picked[id].home), away: Number(picked[id].away), ...(props.length ? effOf(id) : {}) })),
      });
      if (!r.ok) {
        setError(r.message);
        return;
      }
      // Invites are sent after the challenge exists; the challenge page shows who was reached.
      if (invite.phones.length > 0) await inviteToChallenge(r.code!, inviteText);
      router.push(`/challenges/${r.code}?created=1`);
    });
  }

  if (!phoneVerified) {
    return (
      <Banner kind="error">
        {tr("Confirm your phone number before playing for money.")} <Link href="/profile" className="underline">{tr("Go to Profile")}</Link>
      </Banner>
    );
  }

  return (
    <div className="pb-36 lg:pb-28">
      {/* progress */}
      <div className="mb-4 grid grid-cols-2 gap-2 text-center text-[11px] font-bold uppercase tracking-wider">
        <button type="button" onClick={() => setStep(1)} className={`rounded-full py-2 ${step === 1 ? "bg-lilac text-ink" : "bg-white/5 text-mist"}`}>
          1 · {tr("Matches & scores")}
        </button>
        <button type="button" disabled={!allScored} onClick={() => setStep(2)} className={`rounded-full py-2 disabled:opacity-40 ${step === 2 ? "bg-lilac text-ink" : "bg-white/5 text-mist"}`}>
          2 · {tr("Stake & players")}
        </button>
      </div>

      {error && <div className="mb-4"><Banner kind="error">{tr(error)}</Banner></div>}

      {step === 1 && (
        <>
          <p className="mb-3 text-sm text-mist">{tr("Tap as many matches as you like (at least one) and type your score for each. Your friends predict the same matches.")}</p>
          <div className="mb-4 rounded-2xl border border-white/10 bg-card/60 p-4">
            <p className="text-sm font-extrabold text-white">{tr("Extra picks")} <span className="font-semibold text-mist">· {tr("+1 point each per match")}</span></p>
            <p className="mt-0.5 text-xs text-mist">{tr("Optional. Everyone who joins answers the same extra picks.")}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {PROP_KEYS.map((k) => {
                const on = props.includes(k);
                return (
                  <button
                    key={k}
                    type="button"
                    title={tr(PROP_INFO[k].help)}
                    aria-pressed={on}
                    onClick={() => setProps((p) => PROP_KEYS.filter((x) => (x === k ? !on : p.includes(x))))}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold ${on ? "border-lilac bg-lilac/20 text-white" : "border-white/10 text-mist"}`}
                  >
                    {on ? "✓ " : "+ "}
                    {tr(PROP_INFO[k].label)}
                  </button>
                );
              })}
            </div>
          </div>
          {matches.length === 0 ? (
            <p className="rounded-2xl bg-card/60 p-5 text-sm text-mist">{tr("No upcoming matches yet. Check back after the next fixtures update.")}</p>
          ) : (
            <>
              <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
                {comps.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setComp(c)}
                    className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold ${comp === c ? "border-lilac bg-lilac/20 text-white" : "border-white/10 text-mist"}`}
                  >
                    {c === "All" || c === "Other" ? tr(c) : c}
                  </button>
                ))}
              </div>
              <div className="space-y-5">
                {byDay.map((day) => (
                  <div key={day[0].kickoff_at}>
                    <p className="mb-2 text-xs font-bold uppercase tracking-widest text-lilac">{dayOf(day[0].kickoff_at, lang)}</p>
                    <div className="space-y-2">
                      {day.map((m) => {
                        const sel = picked[m.id];
                        return (
                          <div
                            key={m.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => toggle(m.id)}
                            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle(m.id)}
                            className={`cursor-pointer rounded-2xl border px-3 py-3 transition ${sel ? "border-lilac/60 bg-lilac/10" : "border-white/5 bg-card/50 hover:border-white/20"}`}
                          >
                            <div className="flex items-center gap-2 text-[11px] text-mist">
                              <span className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-extrabold ${sel ? "border-lilac bg-lilac text-ink" : "border-white/25"}`}>{sel ? "✓" : ""}</span>
                              <span className="font-bold">{timeOf(m.kickoff_at)}</span>
                              <span className="truncate">{m.competition}</span>
                            </div>
                            <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                              <span className="flex min-w-0 items-center justify-end gap-2 text-right">
                                <span className="flex min-w-0 flex-col items-end gap-1">
                                  <span className="max-w-full truncate text-sm font-semibold">{m.home_team}</span>
                                  <FormBar team={m.home_team} form={form[m.home_team]} />
                                </span>
                                <Crest src={m.home_crest} name={m.home_team} size={24} />
                              </span>
                              {sel ? (
                                <span className="flex items-center gap-1.5">
                                  <ScoreStepper max={20} value={sel.home} label={`${m.home_team} score`} onChange={(v) => setPicked((p) => ({ ...p, [m.id]: { ...p[m.id], home: v } }))} />
                                  <span className="text-mist">:</span>
                                  <ScoreStepper max={20} value={sel.away} label={`${m.away_team} score`} onChange={(v) => setPicked((p) => ({ ...p, [m.id]: { ...p[m.id], away: v } }))} />
                                </span>
                              ) : (
                                <span className="px-3 text-xs font-extrabold text-mist">VS</span>
                              )}
                              <span className="flex min-w-0 items-center gap-2">
                                <Crest src={m.away_crest} name={m.away_team} size={24} />
                                <span className="flex min-w-0 flex-col items-start gap-1">
                                  <span className="max-w-full truncate text-sm font-semibold">{m.away_team}</span>
                                  <FormBar team={m.away_team} form={form[m.away_team]} />
                                </span>
                              </span>
                            </div>
                            <CrowdLine crowd={crowd[m.id]} homeTeam={m.home_team} awayTeam={m.away_team} />
                            {sel && (
                              <PropPicker
                                props={props}
                                value={extra[m.id] ?? {}}
                                home={sel.home}
                                away={sel.away}
                                homeTeam={m.home_team}
                                awayTeam={m.away_team}
                                onChange={(v) => setExtra((x) => ({ ...x, [m.id]: v }))}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <div>
            <label htmlFor="ch-title" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-mist">{tr("Challenge name")}</label>
            <input id="ch-title" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          </div>

          <div>
            <label htmlFor="ch-stake" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-mist">{usdMode ? tr("Stake per player (USD)") : tr("Stake per player (ETB)")}</label>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {(usdMode ? QUICK_USD : QUICK_ETB).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setStake(String(q))}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold ${Number(stake) === q ? "border-lilac bg-lilac/20 text-white" : "border-white/10 text-mist"}`}
                >
                  {q.toLocaleString("en-US")}
                </button>
              ))}
            </div>
            <input id="ch-stake" inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value.replace(/\D/g, "").slice(0, 7))} className={inputClass} />
            <p className={`mt-1.5 text-xs ${sErr ? "text-rose-200" : "text-mist"}`}>
              {sErr
                ? tr(sErr)
                : usdMode
                  ? `${unitsLabel(stakeUnits)} (${etbLabel(stakeUnits)}) · ${tr("everyone who joins pays the same. 1 Unit = {n} USD.", { n: usdRate })}`
                  : `${unitsLabel(stakeUnits)} · ${tr("everyone who joins pays the same. 1 Unit = {n} ETB.", { n: ETB_PER_UNIT })}`}
            </p>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-mist">{tr("How many players?")}</span>
            <div className="flex flex-wrap gap-1.5">
              {MAX_OPTIONS.map(([l, v]) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setMaxPlayers(v)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-bold ${maxPlayers === v ? "border-lilac bg-lilac/20 text-white" : "border-white/10 text-mist"}`}
                >
                  {l === "No limit" ? tr(l) : l}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="ch-invite" className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-mist">{tr("Invite players by phone number (optional)")}</label>
            <textarea
              id="ch-invite"
              rows={2}
              value={inviteText}
              onChange={(e) => setInviteText(e.target.value)}
              placeholder={"0911 223 344, 0922 334 455"}
              className={`${inputClass} text-base`}
            />
            <p className="mt-1.5 text-xs text-mist">
              {tr("One per line. Players on GebetaSoccer get a notification in the app and Telegram. Not on GebetaSoccer yet? They are told when they sign up with that number. Nobody pays until they join.")}
            </p>
            {invite.bad.length > 0 && <p className="mt-1 text-xs text-amber-100">{tr("Not an Ethiopian mobile number:")} {invite.bad.join(", ")}</p>}
          </div>

          {!sErr && (
            <div className="rounded-2xl border border-lilac/25 bg-lilac/10 p-4 text-sm">
              <p className="font-extrabold text-white">{tr("Winner gets their stake back + {pct}% of the other players' stakes", { pct: Math.round((1 - CHALLENGE_FEE) * 100) })}</p>
              <ul className="mt-2 space-y-1 text-mist">
                {[2, 3, 5].filter((n) => !maxPlayers || n <= maxPlayers).map((n) => (
                  <li key={n} className="flex justify-between">
                    <span>{tr("{n} players", { n })}</span>
                    <b className="text-white">{etbLabel(challengePrizeUnits(stakeUnits, n))}</b>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-mist/80">
                {tr("Ties share the prize. If nobody joins before the first kickoff, your stake comes back.")}
                {props.length > 0 && ` ${tr("Extra picks:")} ${props.map((k) => tr(PROP_INFO[k].label)).join(", ")} (${tr("+1 point each per match")}).`}
              </p>
            </div>
          )}

          <div className={`rounded-2xl p-4 text-sm ${enough ? "bg-white/5 text-mist" : "border border-amber-200/30 bg-amber-200/10 text-amber-50"}`}>
            {tr("Your balance:")} <b className="text-white">{unitsLabel(balanceUnits)} ({etbLabel(balanceUnits)})</b>
            {!enough && !sErr && (
              <span className="mt-1 block">
                {tr("You need {amount} more. Send it to our Telegram admin, then come back.", { amount: etbLabel(stakeUnits - balanceUnits) })} <Link href="/wallet" className="font-bold underline">{tr("Wallet")}</Link>
              </span>
            )}
          </div>
        </div>
      )}

      {/* action bar */}
      <div className="fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 border-t border-white/10 bg-[#0a0b0c]/90 p-3 backdrop-blur-xl lg:bottom-0 lg:left-72 lg:p-4">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1 text-xs">
            <p className="font-extrabold text-white">{tr("Matches picked: {count}", { count })}</p>
            <p className="text-mist">{count === 0 ? tr("Tap a match to pick it") : allScored ? tr("All picks in") : tr("{n} matches not finished", { n: count - scored })}</p>
          </div>
          {step === 1 ? (
            <button
              type="button"
              disabled={!allScored}
              onClick={() => { setStep(2); window.scrollTo({ top: 0 }); }}
              className="rounded-full bg-lilac px-6 py-3 text-xs font-bold uppercase tracking-wider text-ink disabled:opacity-40"
            >
              {tr("Next")}
            </button>
          ) : (
            <button
              type="button"
              disabled={pending || !allScored || !!sErr || !enough || title.trim().length < 3}
              onClick={submit}
              className="inline-flex items-center gap-2 rounded-full bg-lilac px-6 py-3 text-xs font-bold uppercase tracking-wider text-ink disabled:opacity-40"
            >
              {pending && <SpinnerIcon size={14} className="animate-spin" />} {tr("Create & pay")} {sErr ? "" : etbLabel(stakeUnits)}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
