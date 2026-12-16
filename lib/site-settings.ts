/**
 * Site settings the admin edits in Admin -> Site (stored in site_settings).
 * Read with getSiteSettings() in server components; falls back to sensible
 * defaults so the site works before anything is saved.
 */
import { DEFAULT_BLOCKED_COUNTRIES, parseCountryList } from "@/lib/countries";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";
import { TELEGRAM_URL } from "@/lib/config";

export interface SiteSettings {
  telegram_support: string;
  telegram_channel: string;
  /** Telegram group where players chat and ask for help. Empty = not shown. */
  telegram_group: string;
  tiktok_url: string;
  contact_email: string;
  contact_phone: string;
  /** Where players send deposits, shown by the bot and on the Wallet page. */
  deposit_telebirr: string;
  deposit_cbe: string;
  deposit_name: string;
  competitions: string[];
  show_public_stats: boolean;
  /** Create Morning / Evening / Night rounds by themselves at every match sync. */
  auto_rounds: boolean;
  /** Entry fee of automatic rounds, in Units. */
  auto_round_fee: number;
  /** Price of 1 Unit in USDT for crypto deposits. */
  crypto_usd_per_unit: number;
  /** Send USDT withdrawals by itself, inside these dollar limits (0097). */
  usdt_auto_enabled: boolean;
  usdt_auto_max_each: number;
  usdt_auto_max_user_day: number;
  usdt_auto_max_app_day: number;
  /** ISO codes of countries where abroad sign-up is refused. */
  blocked_countries: string[];
}

/** Leagues our football data plan can sync (free tier). */
export const ALL_COMPETITIONS = [
  { code: "PL", name: "Premier League", label: "Premier League", country: "England", hue: "from-[#6d5bd0] to-[#3b2f80]" },
  { code: "CL", name: "UEFA Champions League", label: "Champions League", country: "Europe", hue: "from-[#4a5bd6] to-[#1f2a73]" },
  { code: "PD", name: "Primera Division", label: "La Liga", country: "Spain", hue: "from-[#c0566b] to-[#6b2335]" },
  { code: "SA", name: "Serie A", label: "Serie A", country: "Italy", hue: "from-[#3d8bd1] to-[#1b4570]" },
  { code: "BL1", name: "Bundesliga", label: "Bundesliga", country: "Germany", hue: "from-[#d0564f] to-[#6e2420]" },
  { code: "FL1", name: "Ligue 1", label: "Ligue 1", country: "France", hue: "from-[#5a8f6a] to-[#244331]" },
  { code: "ELC", name: "Championship", label: "Championship", country: "England", hue: "from-[#52c026] to-[#1f4a14]" },
  { code: "DED", name: "Eredivisie", label: "Eredivisie", country: "Netherlands", hue: "from-[#e08a45] to-[#7a431a]" },
  { code: "PPL", name: "Primeira Liga", label: "Primeira Liga", country: "Portugal", hue: "from-[#3fa37a] to-[#1a5139]" },
  { code: "BSA", name: "Campeonato Brasileiro Série A", label: "Brasileirão", country: "Brazil", hue: "from-[#c9b240] to-[#5f531a]" },
  { code: "WC", name: "FIFA World Cup", label: "World Cup", country: "International", hue: "from-[#b38a3e] to-[#5a4219]" },
  { code: "EC", name: "European Championship", label: "Euros", country: "Europe", hue: "from-[#4d7fd6] to-[#213a6d]" },
] as const;

const envCompetitions = (process.env.FOOTBALL_COMPETITIONS ?? "PL")
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);

export const DEFAULT_SETTINGS: SiteSettings = {
  telegram_support: TELEGRAM_URL,
  telegram_channel: "https://t.me/GebetaSoccerOfficial",
  telegram_group: "",
  tiktok_url: "https://www.tiktok.com/@gebetasoccer",
  contact_email: "",
  contact_phone: "",
  deposit_telebirr: "+251912215057",
  deposit_cbe: "1000354209725",
  deposit_name: "",
  competitions: envCompetitions,
  show_public_stats: false,
  auto_rounds: true,
  auto_round_fee: 1,
  crypto_usd_per_unit: 1.5,
  usdt_auto_enabled: false,
  usdt_auto_max_each: 30,
  usdt_auto_max_user_day: 80,
  usdt_auto_max_app_day: 350,
  blocked_countries: [...DEFAULT_BLOCKED_COUNTRIES],
};

function merge(rows: { key: string; value: unknown }[]): SiteSettings {
  const s: SiteSettings = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    const v = r.value;
    switch (r.key) {
      case "telegram_support":
        if (typeof v === "string" && /^https:\/\/t\.me\/\S+$/.test(v)) s.telegram_support = v;
        break;
      case "telegram_channel":
        if (typeof v === "string" && /^https:\/\/t\.me\/\S+$/.test(v)) s.telegram_channel = v; // empty = our official channel
        break;
      case "telegram_group":
        if (typeof v === "string" && /^https:\/\/t\.me\/\S+$/.test(v)) s.telegram_group = v;
        break;
      case "tiktok_url":
        if (typeof v === "string" && /^https:\/\/(www\.)?tiktok\.com\/@\S+$/.test(v)) s.tiktok_url = v;
        break;
      case "contact_email":
        if (typeof v === "string") s.contact_email = v;
        break;
      case "contact_phone":
        if (typeof v === "string") s.contact_phone = v;
        break;
      case "deposit_telebirr":
        if (typeof v === "string" && /^\+?\d{9,15}$/.test(v)) s.deposit_telebirr = v;
        break;
      case "deposit_cbe":
        if (typeof v === "string" && /^\d{8,20}$/.test(v)) s.deposit_cbe = v;
        break;
      case "deposit_name":
        if (typeof v === "string") s.deposit_name = v.slice(0, 80);
        break;
      case "competitions":
        if (Array.isArray(v) && v.length) s.competitions = v.map(String).filter((c) => ALL_COMPETITIONS.some((x) => x.code === c));
        break;
      case "show_public_stats":
        if (typeof v === "boolean") s.show_public_stats = v;
        break;
      case "auto_rounds":
        if (typeof v === "boolean") s.auto_rounds = v;
        break;
      case "auto_round_fee":
        if (typeof v === "number" && v >= 0.5 && v <= 50) s.auto_round_fee = v;
        break;
      case "crypto_usd_per_unit":
        if (typeof v === "number" && v >= 0.1 && v <= 20) s.crypto_usd_per_unit = v;
        break;
      case "usdt_auto_enabled":
        if (typeof v === "boolean") s.usdt_auto_enabled = v;
        break;
      case "usdt_auto_max_each":
      case "usdt_auto_max_user_day":
      case "usdt_auto_max_app_day":
        if (typeof v === "number" && v >= 0) s[r.key] = v;
        break;
      case "blocked_countries":
        if (Array.isArray(v)) s.blocked_countries = parseCountryList(v.map(String).join(","));
        break;
    }
  }
  if (s.competitions.length === 0) s.competitions = DEFAULT_SETTINGS.competitions;
  return s;
}

export const SITE_SETTINGS_TAG = "site-settings";

/** Settings rows, cached on the server for 5 minutes (Admin -> Site clears the cache on save). */
const loadRows = unstable_cache(
  async (): Promise<{ key: string; value: unknown }[] | null> => {
    if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return null;
    const sb = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
    const { data, error } = await sb.from("site_settings").select("key, value");
    return error || !data ? null : (data as { key: string; value: unknown }[]);
  },
  ["site-settings-v1"],
  { revalidate: 300, tags: [SITE_SETTINGS_TAG] },
);

/** Never throws: on any problem the defaults are used. */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const rows = await loadRows();
    return rows ? merge(rows) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
});

/** "@GebetaSoccer" from "https://t.me/GebetaSoccer" */
export const telegramHandle = (url: string) => "@" + url.replace(/^https?:\/\/t\.me\//, "").replace(/\/$/, "");
