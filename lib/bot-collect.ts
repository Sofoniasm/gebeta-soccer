/**
 * Sales persons (collectors) in the Telegram bot.
 *   /sales            apply to become a sales person (admin approves), or open the sales menu
 *   /deposit          a sales person chooses "for me" or "for another player"
 * For another player: phone or username -> the bot shows the name -> the cash amount -> confirm -> the line goes
 * into the collector's open batch -> "Send batch" asks for the Telebirr/CBE transaction number -> the batch waits
 * for the admin. Nothing is credited until the admin approves it (website admin page): the bot never moves money.
 * Every step checks that the sender is an approved collector.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { sendMessage, tg } from "@/lib/telegram";
import { DEFAULT_BOT_LANG, savedLang } from "@/lib/i18n/player-lang";
import { getSiteSettings } from "@/lib/site-settings";
import { BOT_TEXT } from "@/lib/i18n/bot";
import { notifyAdminsOfApplication, notifyAdminsOfBatch } from "@/lib/collector-notify";
import { parseCollectAmount } from "@/lib/collect-amount";
import type { Lang } from "@/lib/i18n";

const ETB_PER_UNIT = 200;
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const mask = (p: string | null | undefined) => (p ?? "").replace(/^(\+2519?\d{2})\d{4}(\d{2})$/, "$1••••$2");
const etbText = (n: number) => `${Math.round(n).toLocaleString("en-US")} ETB`;
const STATE_MAX_AGE_MS = 30 * 60_000;

type Row = { id: string; username: string; collector_rate: number | null; phone_verified_at: string | null };


const T = {
  en: {
    unlinked: "Your Telegram is not linked to a GebetaSoccer account yet. Tap Play, log in once, then try again.",
    intro: "🤝 <b>Become a sales person</b>\nYou collect cash from players and deposit it for them. You earn a commission on a player's first deposit. The admin approves every application. Apply now?",
    applyButton: "Apply",
    applied: "✅ Your application was sent. You will get a message when the admin decides.",
    pending: "⏳ Your application is waiting for the admin.",
    already: "You are already a sales person.",
    menu: (rate: string) => `🤝 <b>Sales menu</b> (commission ${rate})\nChoose what to do.`,
    forMe: "For me",
    forOther: "For another player",
    sendBatch: "Send batch to admin",
    viewBatch: "My open batch",
    choose: "Do you want to deposit for yourself or for another player?",
    askWho: "Send the player's <b>phone number</b> or <b>username</b>.",
    found: (name: string, phone: string, first: boolean) => `👤 <b>${name}</b> ${phone}\n${first ? "This looks like their first deposit.\n" : ""}\nHow much cash did they give you? Send the amount in birr (at least 1,000, in steps of 50).`,
    badAmount: "Please send a number in birr: at least 1,000, in steps of 50 (for example 1500).",
    confirm: (name: string, etb: string) => `Add <b>${name}</b> · <b>${etb}</b> to your batch?`,
    yes: "✅ Add",
    no: "Cancel",
    added: (name: string, etb: string, n: number, total: string) => `✅ Added ${name} · ${etb}.\nYour open batch: ${n} player${n === 1 ? "" : "s"}, ${total} in total.`,
    another: "Add another player",
    askRef: "Send the <b>Telebirr or CBE transaction number</b> of the payment you made to the admin (or a short note).",
    sent: (id: number) => `📨 Batch #${id} was sent to the admin. Send the money to the admin now. The players are credited only after the admin approves it.`,
    noBatch: "Your batch is empty. Add a player first.",
    batchLine: (name: string, etb: string) => `• ${name} · ${etb}`,
    emptyView: "You have no open batch.",
    cancelled: "Cancelled.",
    expired: "That took too long. Start again from /deposit.",
    notAgent: "This is only for approved sales persons. Send /sales to apply.",
    error: (m: string) => `⚠️ ${m}`,
  },
  am: {
    unlinked: "ቴሌግራምዎ ገና ከገበታሶከር መለያ ጋር አልተገናኘም። ይጫወቱን ተጭነው አንድ ጊዜ ይግቡ፣ ከዚያ እንደገና ይሞክሩ።",
    intro: "🤝 <b>የሽያጭ ሰው ይሁኑ</b>\nከተጫዋቾች ጥሬ ገንዘብ ሰብስበው ለእነሱ ገቢ ያደርጋሉ። በተጫዋች የመጀመሪያ ገቢ ላይ ኮሚሽን ያገኛሉ። ሁሉንም ማመልከቻ አስተዳዳሪው ያጸድቃል። አሁን ያመልክቱ?",
    applyButton: "ያመልክቱ",
    applied: "✅ ማመልከቻዎ ተልኳል። አስተዳዳሪው ሲወስን መልዕክት ይደርስዎታል።",
    pending: "⏳ ማመልከቻዎ አስተዳዳሪውን እየጠበቀ ነው።",
    already: "ቀድሞውኑ የሽያጭ ሰው ነዎት።",
    menu: (rate: string) => `🤝 <b>የሽያጭ ምናሌ</b> (ኮሚሽን ${rate})\nምን ማድረግ ይፈልጋሉ?`,
    forMe: "ለራሴ",
    forOther: "ለሌላ ተጫዋች",
    sendBatch: "ቡድኑን ለአስተዳዳሪው ላክ",
    viewBatch: "ክፍት ቡድኔ",
    choose: "ለራስዎ ወይስ ለሌላ ተጫዋች ገቢ ማድረግ ይፈልጋሉ?",
    askWho: "የተጫዋቹን <b>ስልክ ቁጥር</b> ወይም <b>የተጠቃሚ ስም</b> ይላኩ።",
    found: (name: string, phone: string, first: boolean) => `👤 <b>${name}</b> ${phone}\n${first ? "ይህ የመጀመሪያ ገቢው ይመስላል።\n" : ""}\nስንት ጥሬ ገንዘብ ሰጡዎት? መጠኑን በብር ይላኩ (ቢያንስ 1,000፣ በ50 ደረጃ)።`,
    badAmount: "እባክዎ በብር ቁጥር ይላኩ፦ ቢያንስ 1,000፣ በ50 ደረጃ (ለምሳሌ 1500)።",
    confirm: (name: string, etb: string) => `<b>${name}</b> · <b>${etb}</b> ወደ ቡድንዎ ይጨመር?`,
    yes: "✅ ጨምር",
    no: "ሰርዝ",
    added: (name: string, etb: string, n: number, total: string) => `✅ ${name} · ${etb} ተጨምሯል።\nክፍት ቡድንዎ፦ ${n} ተጫዋች፣ በአጠቃላይ ${total}።`,
    another: "ሌላ ተጫዋች ጨምር",
    askRef: "ለአስተዳዳሪው የከፈሉበትን <b>የቴሌብር ወይም የሲቢኢ የግብይት ቁጥር</b> (ወይም አጭር ማስታወሻ) ይላኩ።",
    sent: (id: number) => `📨 ቡድን #${id} ለአስተዳዳሪው ተልኳል። አሁን ገንዘቡን ለአስተዳዳሪው ይላኩ። ተጫዋቾቹ የሚገቡት አስተዳዳሪው ካጸደቀ በኋላ ብቻ ነው።`,
    noBatch: "ቡድንዎ ባዶ ነው። መጀመሪያ ተጫዋች ይጨምሩ።",
    batchLine: (name: string, etb: string) => `• ${name} · ${etb}`,
    emptyView: "ክፍት ቡድን የለዎትም።",
    cancelled: "ተሰርዟል።",
    expired: "ጊዜው አልፏል። ከ/deposit እንደገና ይጀምሩ።",
    notAgent: "ይህ ለጸደቁ የሽያጭ ሰዎች ብቻ ነው። ለማመልከት /sales ይላኩ።",
    error: (m: string) => `⚠️ ${m}`,
  },
};

const btn = (text: string, data: string) => ({ text, callback_data: data });
const kb = (...rows: { text: string; callback_data: string }[][]) => ({ reply_markup: { inline_keyboard: rows } });

async function langFor(chatId: number): Promise<Lang> {
  return (await savedLang(chatId)) ?? DEFAULT_BOT_LANG;
}

async function profileOf(fromId: number | undefined): Promise<Row | null> {
  if (!fromId) return null;
  const { data } = await createAdminClient().from("profiles").select("id, username, collector_rate, phone_verified_at").eq("telegram_user_id", fromId).maybeSingle();
  return (data as Row | null) ?? null;
}

const rateText = (rate: number | null) => `${((rate ?? 0) * 100).toFixed(((rate ?? 0) * 100) % 1 ? 1 : 0)}%`;

/** /deposit for an approved sales person: for me, or for another player. Returns false when the sender is not one (the normal /deposit text is shown). */
export async function sendDepositChoice(chatId: number, fromId: number | undefined): Promise<boolean> {
  const me = await profileOf(fromId);
  if (!me || me.collector_rate === null) return false;
  const lang = await langFor(chatId);
  const t = T[lang];
  await sendMessage(chatId, t.choose, kb([btn(t.forMe, "sc:me"), btn(t.forOther, "sc:other")]));
  return true;
}

/** /sales: apply, or the sales menu. */
export async function handleSalesCommand(chatId: number, fromId: number | undefined): Promise<void> {
  const lang = await langFor(chatId);
  const t = T[lang];
  const me = await profileOf(fromId);
  if (!me) {
    await sendMessage(chatId, t.unlinked);
    return;
  }
  if (me.collector_rate !== null) {
    await sendMessage(chatId, t.menu(rateText(me.collector_rate)), kb([btn(t.forOther, "sc:other")], [btn(t.viewBatch, "sc:view"), btn(t.sendBatch, "sc:send")]));
    return;
  }
  const { data: pending } = await createAdminClient().from("collector_applications").select("id").eq("user_id", me.id).eq("status", "pending").maybeSingle();
  if (pending) {
    await sendMessage(chatId, t.pending);
    return;
  }
  await sendMessage(chatId, t.intro, kb([btn(t.applyButton, "sc:apply")]));
}

async function setState(chatId: number, userId: string, step: string, extra: { who_user_id?: string | null; etb?: number | null } = {}) {
  await createAdminClient().from("telegram_collect_state").upsert(
    { chat_id: chatId, user_id: userId, step, who_user_id: extra.who_user_id ?? null, etb: extra.etb ?? null, updated_at: new Date().toISOString() },
    { onConflict: "chat_id" },
  );
}
const clearState = (chatId: number) => createAdminClient().from("telegram_collect_state").delete().eq("chat_id", chatId);

async function fetchStateRow(chatId: number) {
  const { data } = await createAdminClient().from("telegram_collect_state").select("step, who_user_id, etb, updated_at, user_id").eq("chat_id", chatId).maybeSingle();
  return data;
}

async function getState(chatId: number, userId: string) {
  return checkState(chatId, userId, await fetchStateRow(chatId));
}

async function checkState(chatId: number, userId: string, data: Awaited<ReturnType<typeof fetchStateRow>>) {
  if (!data || data.user_id !== userId) return null;
  if (Date.now() - new Date(data.updated_at as string).getTime() > STATE_MAX_AGE_MS) {
    await clearState(chatId);
    return null;
  }
  return data as { step: "who" | "amount" | "confirm" | "reference"; who_user_id: string | null; etb: number | null };
}

/** Taps on the inline buttons of the sales flow (callback data starts with "sc:"). */
export async function handleCollectCallback(cb: { id: string; from: { id: number }; data?: string; message?: { chat: { id: number }; message_id: number } }): Promise<void> {
  const action = (cb.data ?? "").slice(3);
  const chatId = cb.message?.chat.id ?? cb.from.id;
  const lang = await langFor(chatId);
  const t = T[lang];
  await tg("answerCallbackQuery", { callback_query_id: cb.id }).catch(() => null);
  const me = await profileOf(cb.from.id);
  if (!me) {
    await sendMessage(chatId, t.unlinked);
    return;
  }
  const admin = createAdminClient();

  if (action === "apply") {
    const { data, error } = await admin.rpc("apply_collector", { p_user: me.id, p_note: null });
    if (error) {
      await sendMessage(chatId, t.error(esc(error.message)));
      return;
    }
    if (data === "applied") {
      await sendMessage(chatId, t.applied);
      await notifyAdminsOfApplication(me.id);
    } else await sendMessage(chatId, data === "already" ? t.already : t.pending);
    return;
  }

  if (me.collector_rate === null) {
    await sendMessage(chatId, t.notAgent);
    return;
  }

  if (action === "me") {
    const s = await getSiteSettings();
    await sendMessage(chatId, BOT_TEXT[lang].needUnits(s.telegram_support, s.deposit_telebirr, s.deposit_cbe, s.deposit_name), { disable_web_page_preview: true });
    return;
  }
  if (action === "other") {
    await setState(chatId, me.id, "who");
    await sendMessage(chatId, t.askWho, kb([btn(t.no, "sc:no")]));
    return;
  }
  if (action === "no") {
    await clearState(chatId);
    await sendMessage(chatId, t.cancelled);
    return;
  }
  if (action === "view") {
    const { data: batch } = await admin.from("deposit_batches").select("id").eq("collector_id", me.id).eq("status", "draft").maybeSingle();
    const { data: lines } = batch ? await admin.from("deposit_batch_lines").select("units, profiles(username)").eq("batch_id", batch.id) : { data: [] };
    const rows = (lines ?? []) as unknown as { units: number; profiles: { username: string } | null }[];
    if (!rows.length) {
      await sendMessage(chatId, t.emptyView);
      return;
    }
    const total = rows.reduce((a, l) => a + Number(l.units) * ETB_PER_UNIT, 0);
    await sendMessage(chatId, rows.map((l) => t.batchLine(esc(l.profiles?.username ?? "?"), etbText(Number(l.units) * ETB_PER_UNIT))).join("\n") + `\n\n<b>${etbText(total)}</b>`, kb([btn(t.sendBatch, "sc:send")]));
    return;
  }
  if (action === "send") {
    const { data: batch } = await admin.from("deposit_batches").select("id").eq("collector_id", me.id).eq("status", "draft").maybeSingle();
    const { count } = batch ? await admin.from("deposit_batch_lines").select("id", { count: "exact", head: true }).eq("batch_id", batch.id) : { count: 0 };
    if (!batch || !count) {
      await sendMessage(chatId, t.noBatch);
      return;
    }
    // The money is handed over by hand, so no transaction number is asked: the admin gets the batch right away.
    const { data: id, error } = await admin.rpc("collector_submit_batch_for", { p_collector: me.id, p_reference: `Manual handover · batch #${batch.id}` });
    if (error) {
      await sendMessage(chatId, t.error(esc(error.message)));
      return;
    }
    await clearState(chatId);
    await sendMessage(chatId, t.sent(Number(id)));
    await notifyAdminsOfBatch(Number(id), me.id);
    return;
  }
  if (action === "yes") {
    const st = await getState(chatId, me.id);
    if (!st || st.step !== "confirm" || !st.who_user_id || !st.etb) {
      await sendMessage(chatId, t.expired);
      return;
    }
    const { data, error } = await admin.rpc("collector_add_line_for", { p_collector: me.id, p_user: st.who_user_id, p_etb: st.etb });
    await clearState(chatId);
    if (error) {
      await sendMessage(chatId, t.error(esc(error.message)));
      return;
    }
    const r = data as { username: string; players: number; total_units: number };
    await sendMessage(chatId, t.added(esc(r.username), etbText(st.etb), Number(r.players), etbText(Number(r.total_units) * ETB_PER_UNIT)), kb([btn(t.another, "sc:other")], [btn(t.sendBatch, "sc:send")]));
    return;
  }
}

/** Text typed while a sales step is waiting (phone, amount, reference). Returns true when it was used. */
export async function handleCollectText(chatId: number, fromId: number | undefined, text: string): Promise<boolean> {
  // The sender's profile and the chat's saved step do not depend on each other: ask both at once.
  const [me, row] = await Promise.all([profileOf(fromId), fetchStateRow(chatId)]);
  if (!me || me.collector_rate === null) return false;
  const st = await checkState(chatId, me.id, row);
  if (!st) return false;
  const lang = await langFor(chatId);
  const t = T[lang];
  const admin = createAdminClient();

  if (st.step === "who") {
    const { data, error } = await admin.rpc("collector_lookup_for", { p_collector: me.id, p_who: text });
    if (error) {
      await sendMessage(chatId, t.error(esc(error.message)));
      return true;
    }
    const p = data as { id: string; username: string; phone: string | null; has_deposited: boolean };
    await setState(chatId, me.id, "amount", { who_user_id: p.id });
    await sendMessage(chatId, t.found(esc(p.username), mask(p.phone), !p.has_deposited), kb([btn(t.no, "sc:no")]));
    return true;
  }
  if (st.step === "amount") {
    const etb = parseCollectAmount(text);
    if (etb === null) {
      await sendMessage(chatId, t.badAmount);
      return true;
    }
    const { data: who } = await admin.from("profiles").select("username").eq("id", st.who_user_id ?? "").maybeSingle();
    await setState(chatId, me.id, "confirm", { who_user_id: st.who_user_id, etb });
    await sendMessage(chatId, t.confirm(esc(who?.username ?? "?"), etbText(etb)), kb([btn(t.yes, "sc:yes"), btn(t.no, "sc:no")]));
    return true;
  }
  if (st.step === "reference") {
    const { data, error } = await admin.rpc("collector_submit_batch_for", { p_collector: me.id, p_reference: text });
    if (error) {
      await sendMessage(chatId, t.error(esc(error.message)));
      return true;
    }
    await clearState(chatId);
    await sendMessage(chatId, t.sent(Number(data)));
    await notifyAdminsOfBatch(Number(data), me.id);
    return true;
  }
  // "confirm" waits for a button tap; ignore typed text
  return true;
}
