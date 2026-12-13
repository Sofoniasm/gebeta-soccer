/**
 * Where players send deposits and get help (Telegram admin).
 * Can be overridden with NEXT_PUBLIC_TELEGRAM_URL in Vercel.
 */
export const TELEGRAM_URL = process.env.NEXT_PUBLIC_TELEGRAM_URL || "https://t.me/sofoniasmengistu";
/** The Gebeta Soccer Facebook Page. Can be overridden with NEXT_PUBLIC_FACEBOOK_URL. */
export const FACEBOOK_URL = process.env.NEXT_PUBLIC_FACEBOOK_URL || "https://www.facebook.com/profile.php?id=61597198604485";
export const TELEGRAM_HANDLE = "@" + TELEGRAM_URL.replace(/^https?:\/\/t\.me\//, "").replace(/\/$/, "");
