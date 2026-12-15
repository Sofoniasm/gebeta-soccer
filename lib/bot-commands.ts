/**
 * Telegram bot commands: /help, /deposit, /login, /balance, /rounds, /settings, /english, /amharic.
 * Replies in the chat's chosen language (Amharic until they pick English). Server only.
 */
import { freeMinPlayers, isFreeRound } from "@/lib/free-round";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage } from "@/lib/telegram";
import { SITE_URL as SITE } from "@/lib/site";
import { getActiveRounds, getRoundPool } from "@/lib/rounds";
import { formatDate, formatEtb, formatKickoff } from "@/lib/format";
import { unitsToEtb, formatUnits } from "@/lib/money";
import { getSiteSettings } from "@/lib/site-settings";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { DEFAULT_BOT_LANG, savedLang } from "@/lib/i18n/player-lang";
import { sendWaysToPlay } from "@/lib/telegram-play";
import { handleSalesCommand, sendDepositChoice } from "@/lib/bot-collect";

type Lang = "en" | "am";
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const T = {
  en: {
    play: "⚽ Play GebetaSoccer",
    help: (support: string) =>
      "<b>GebetaSoccer bot</b>\n\n" +
      "/start – make your account\n" +
      "/deposit – how to send money (Telebirr, CBE)\n" +
      "/login – open in your web browser, logged in\n" +
      "/rounds – open rounds, prize pots and lock times\n" +
      "/balance – your wallet and Premium\n" +
      "/settings – your account and language\n" +
      "/amharic – reply in Amharic\n\n" +
      `Tap <b>Play</b> to predict right here in Telegram.\nHelp from a person: ${support}`,
    unlinked: "Your Telegram isn't linked to a GebetaSoccer account yet. Tap <b>Play</b> and log in once, then try again.",
    balance: (u: string, units: string, etb: string, premium: string) => `👛 <b>${u}</b>\nWallet: <b>${units}</b> (${etb})\n${premium}`,
    premiumOn: (d: string) => `⭐ Premium until ${d}`,
    premiumOff: "Premium: not active",
    noRounds: "No round is open right now. Rounds open by themselves for the weekend, the Champions League and busy midweeks, when at least 8 matches are played within two days.",
    roundsTitle: "<b>Open rounds</b>",
    open: (lock: string) => `🟢 open · locks ${lock} EAT`,
    inPlay: "🔴 in play",
    pot: (etb: string, slips: number, players: number) => `pot ${etb} · ${slips} slips · ${players} players`,
    freePot: (etb: string, players: number, min: number) => `🎁 free to enter · prize ${etb} · ${players}/${min} players needed`,
    settings: (lang: string, acct: string) => `⚙️ <b>Settings</b>\nLanguage: ${lang}\nAccount: ${acct}\n\n/english · /amharic to change the language.`,
    linked: (u: string) => `linked to <b>${u}</b>`,
    notLinked: "not linked (tap Play and log in)",
    langName: "English",
    langSet: "✅ The bot will reply in English.",
    unknown: "I didn't understand that. Send /help to see what I can do.",
  },
  am: {
    play: "⚽ ገበታሶከርን ይጫወቱ",
    help: (support: string) =>
      "<b>የገበታሶከር ቦት</b>\n\n" +
      "/start – መለያ ለመክፈት\n" +
      "/deposit – ገንዘብ እንዴት እንደሚልኩ (ቴሌብር፣ CBE)\n" +
      "/login – በብራውዘርዎ ገብተው ለመክፈት\n" +
      "/rounds – ክፍት ዙሮች፣ የሽልማት ገንዳና የመዝጊያ ሰዓት\n" +
      "/balance – ዋሌትዎና ፕሪሚየም\n" +
      "/settings – መለያዎና ቋንቋ\n" +
      "/english – በእንግሊዝኛ መልስ\n\n" +
      `እዚሁ ቴሌግራም ላይ ለመገመት <b>ይጫወቱ</b>ን ይንኩ።\nየሰው እርዳታ፦ ${support}`,
    unlinked: "ቴሌግራምዎ ገና ከገበታሶከር መለያ ጋር አልተገናኘም። <b>ይጫወቱ</b>ን ተጭነው አንድ ጊዜ ይግቡ፣ ከዚያ እንደገና ይሞክሩ።",
    balance: (u: string, units: string, etb: string, premium: string) => `👛 <b>${u}</b>\nዋሌት፦ <b>${units}</b> (${etb})\n${premium}`,
    premiumOn: (d: string) => `⭐ ፕሪሚየም እስከ ${d}`,
    premiumOff: "ፕሪሚየም፦ ንቁ አይደለም",
    noRounds: "አሁን ክፍት ዙር የለም። በሳምንቱ መጨረሻ፣ በቻምፒዮንስ ሊግ እና ብዙ ጨዋታ ባለባቸው የሳምንት አጋማሽ ቀናት፣ በሁለት ቀን ውስጥ ቢያንስ 8 ጨዋታዎች ሲኖሩ ዙሮች በራሳቸው ይከፈታሉ።",
    roundsTitle: "<b>ክፍት ዙሮች</b>",
    open: (lock: string) => `🟢 ክፍት · የሚዘጋው ${lock}`,
    inPlay: "🔴 እየተጫወተ ነው",
    pot: (etb: string, slips: number, players: number) => `ገንዳ ${etb} · ${slips} ስሊፖች · ${players} ተጫዋቾች`,
    freePot: (etb: string, players: number, min: number) => `🎁 መግቢያ ነጻ · ሽልማት ${etb} · ${players}/${min} ተጫዋቾች`,
    settings: (lang: string, acct: string) => `⚙️ <b>ቅንብሮች</b>\nቋንቋ፦ ${lang}\nመለያ፦ ${acct}\n\nቋንቋ ለመቀየር /english · /amharic።`,
    linked: (u: string) => `ከ<b>${u}</b> ጋር ተገናኝቷል`,
    notLinked: "አልተገናኘም (ይጫወቱን ተጭነው ይግቡ)",
    langName: "አማርኛ",
    langSet: "✅ ቦቱ ከአሁን በኋላ በአማርኛ ይመልሳል።",
    unknown: "አልገባኝም። ምን ማድረግ እንደምችል ለማየት /help ይላኩ።",
  },
};

const playButton = (lang: Lang) => ({
  reply_markup: { inline_keyboard: [[{ text: T[lang].play, web_app: { url: `${SITE}/tma` } }]] },
});

export async function getBotLang(chatId: number): Promise<Lang> {
  return (await savedLang(chatId)) ?? DEFAULT_BOT_LANG;
}

async function setBotLang(chatId: number, lang: Lang) {
  await createAdminClient().from("telegram_prefs").upsert({ chat_id: chatId, lang, updated_at: new Date().toISOString() }, { onConflict: "chat_id" });
}

const day = (iso: string, lang: Lang) => formatDate(iso, lang, { day: "numeric", month: "short", year: "numeric" });

/** Handle a command. Returns true when the message was a command we answered. */
export async function handleBotCommand(chatId: number, fromId: number | undefined, text: string): Promise<boolean> {
  const cmd = text.trim().split(/\s+/)[0].toLowerCase().replace(/@\w+$/, "");
  if (!["/help", "/deposit", "/sales", "/login", "/balance", "/rounds", "/settings", "/english", "/amharic", "/language", "/stop"].includes(cmd)) return false;
  const admin = createAdminClient();

  if (cmd === "/english" || cmd === "/amharic") {
    const lang: Lang = cmd === "/amharic" ? "am" : "en";
    await setBotLang(chatId, lang);
    await sendMessage(chatId, T[lang].langSet, playButton(lang));
    return true;
  }

  if (cmd === "/stop") {
    // Turns off the weekly "add Units" reminder (lib/deposit-nudges.ts). Nothing else changes.
    await admin.from("profiles").update({ nudge_off: true }).eq("telegram_user_id", fromId ?? chatId);
    await sendMessage(chatId, BOT_TEXT[await getBotLang(chatId)].nudgeStopped);
    return true;
  }

  const lang = await getBotLang(chatId);
  const t = T[lang];
  const { data: me } = fromId
    ? await admin.from("profiles").select("id, username, balance_units").eq("telegram_user_id", fromId).maybeSingle()
    : { data: null };

  if (cmd === "/help") {
    const { telegram_support, telegram_group } = await getSiteSettings();
    const group = telegram_group ? `
${lang === "am" ? "የውይይት ግሩፕ፦" : "Community group:"} ${telegram_group}` : "";
    await sendMessage(chatId, t.help(telegram_support) + group, playButton(lang));
    return true;
  }

  if (cmd === "/sales") {
    await handleSalesCommand(chatId, fromId);
    return true;
  }

  if (cmd === "/deposit") {
    // An approved sales person chooses "for me" or "for another player".
    if (await sendDepositChoice(chatId, fromId)) return true;
    const s = await getSiteSettings();
    await sendMessage(chatId, BOT_TEXT[lang].needUnits(s.telegram_support, s.deposit_telebirr, s.deposit_cbe, s.deposit_name), { disable_web_page_preview: true });
    return true;
  }

  if (cmd === "/login") {
    if (!me) await sendMessage(chatId, BOT_TEXT[lang].loginUnknown);
    else await sendWaysToPlay(chatId, lang, BOT_TEXT[lang].browserLogin);
    return true;
  }

  if (cmd === "/balance") {
    if (!me) {
      await sendMessage(chatId, t.unlinked, playButton(lang));
      return true;
    }
    const { data: sub } = await admin.from("subscriptions").select("current_period_end").eq("user_id", me.id).maybeSingle();
    const active = sub && new Date(sub.current_period_end).getTime() > Date.now();
    const units = Number(me.balance_units);
    await sendMessage(chatId, t.balance(esc(me.username), formatUnits(units, lang), formatEtb(unitsToEtb(units), lang), active ? t.premiumOn(day(sub!.current_period_end, lang)) : t.premiumOff), playButton(lang));
    return true;
  }

  if (cmd === "/rounds") {
    const rounds = await getActiveRounds(admin);
    if (rounds.length === 0) {
      await sendMessage(chatId, t.noRounds, playButton(lang));
      return true;
    }
    const lines: string[] = [t.roundsTitle, ""];
    for (const r of rounds.slice(0, 8)) {
      const pool = await getRoundPool(admin, r.id);
      lines.push(`<b>${esc(r.name)}</b>`);
      lines.push(r.bettable && r.lock_at ? t.open(formatKickoff(r.lock_at, lang)) : t.inPlay);
      const prize = formatEtb(unitsToEtb(pool.prize_fund_units), lang);
      lines.push(isFreeRound(r) ? t.freePot(prize, pool.players, freeMinPlayers(r)) : t.pot(prize, pool.entrants, pool.players));
      lines.push("");
    }
    await sendMessage(chatId, lines.join("\n"), playButton(lang));
    return true;
  }

  // /settings, /language
  await sendMessage(chatId, t.settings(t.langName, me ? t.linked(esc(me.username)) : t.notLinked), playButton(lang));
  return true;
}

/** Commands shown in Telegram's "/" menu: Amharic for everyone (/english is in the list). */
export const BOT_COMMANDS = [
  { command: "start", description: "ገበታሶከርን ክፈት" },
  { command: "deposit", description: "ገንዘብ ላክ፦ ቴሌብር ወይም CBE" },
  { command: "sales", description: "የሽያጭ ሰው ሁኑ ወይም ለሌላ ገቢ አድርጉ" },
  { command: "login", description: "በብራውዘር ክፈት" },
  { command: "rounds", description: "ክፍት ዙሮችና የሽልማት ገንዳ" },
  { command: "balance", description: "ዋሌቴና ፕሪሚየም" },
  { command: "settings", description: "መለያና ቋንቋ" },
  { command: "help", description: "ቦቱ ምን ይሰራል" },
  { command: "english", description: "በእንግሊዝኛ መልስ" },
  { command: "amharic", description: "በአማርኛ መልስ" },
];
