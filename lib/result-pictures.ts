/**
 * After a round settles, each player with Telegram gets two pictures: their own slip and the
 * winner's (picks, name, photo, masked phone). Server only. Never throws: a picture must never
 * undo or delay a settlement for long. The same pictures stay under My results.
 */
import { loadSlipCard, slipCardResponse } from "@/lib/slip-card-data";
import { sendPhoto } from "@/lib/telegram";
import { DEFAULT_BOT_LANG } from "@/lib/i18n/player-lang";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Admin = any;

/** Sending stops after this long, so a big round cannot run the server function out of time. */
const BUDGET_MS = 30_000;

const CAPTION = {
  en: { mine: "Your slip and result.", winner: "The winner of this round and their picks." },
  am: { mine: "የእርስዎ ስሊፕ እና ውጤት።", winner: "የዚህ ዙር አሸናፊ እና ግምታቸው።" },
};

/** The winning slips, best first (the biggest payout of the round). */
export async function winningSlipIds(admin: Admin, roundId: number): Promise<number[]> {
  const { data } = await admin.from("wallet_ledger").select("slip_id, amount_units").eq("round_id", roundId).eq("kind", "payout").not("slip_id", "is", null).order("amount_units", { ascending: false }).limit(50);
  const rows = (data ?? []) as { slip_id: number; amount_units: number }[];
  return rows.filter((r) => Number(r.amount_units) === Number(rows[0].amount_units)).map((r) => r.slip_id);
}

export async function sendResultPictures(admin: Admin, roundId: number, standings: { slipId: string; rank: number }[]): Promise<number> {
  let sent = 0;
  try {
    if (!process.env.TELEGRAM_BOT_TOKEN) return 0;
    const [winnerSlip] = await winningSlipIds(admin, roundId);
    if (!winnerSlip) return 0; // nobody won: nothing to show
    const winner = await loadSlipCard(admin, winnerSlip, { winner: true });
    if (!winner) return 0;

    const rankOf = new Map(standings.map((s) => [Number(s.slipId), s.rank]));
    const { data: slips } = await admin.from("slips").select("id, user_id").eq("round_id", roundId);
    const best = new Map<string, number>();
    for (const s of (slips ?? []) as { id: number; user_id: string }[]) {
      const cur = best.get(s.user_id);
      if (cur === undefined || (rankOf.get(s.id) ?? 1e9) < (rankOf.get(cur) ?? 1e9)) best.set(s.user_id, s.id);
    }
    const { data: profs } = await admin.from("profiles").select("id, telegram_user_id").in("id", [...best.keys()]);
    const people = ((profs ?? []) as { id: string; telegram_user_id: number | null }[]).filter((p) => p.telegram_user_id);
    if (people.length === 0) return 0;
    const { data: prefs } = await admin.from("telegram_prefs").select("chat_id, lang").in("chat_id", people.map((p) => p.telegram_user_id));
    const langOf = new Map(((prefs ?? []) as { chat_id: number; lang: "en" | "am" }[]).map((p) => [Number(p.chat_id), p.lang]));

    const png = async (card: NonNullable<typeof winner>) => new Uint8Array(await slipCardResponse(card).arrayBuffer());
    // Uploaded once, then Telegram's own copy is reused for everybody else.
    let winnerPhoto: Uint8Array | string = await png(winner);
    const started = Date.now();
    for (const p of people) {
      if (Date.now() - started > BUDGET_MS) {
        console.error(`[result pictures] round ${roundId}: stopped after ${sent} of ${people.length} players (time limit)`);
        break;
      }
      const chat = Number(p.telegram_user_id);
      const words = CAPTION[langOf.get(chat) ?? DEFAULT_BOT_LANG];
      const own = await loadSlipCard(admin, best.get(p.id)!);
      if (own) await sendPhoto(chat, await png(own), words.mine);
      const res: { ok: boolean; fileId?: string } = await sendPhoto(chat, winnerPhoto, words.winner);
      if (res.fileId) winnerPhoto = res.fileId;
      sent++;
    }
  } catch (e) {
    console.error("[result pictures]", (e as Error).message);
  }
  return sent;
}
