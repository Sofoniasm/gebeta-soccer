import { cookies, headers } from "next/headers";
import { LANG_COOKIE, LANG_HEADER, type Lang } from "@/lib/i18n";
import { makeT, type T } from "@/lib/i18n/app";
import { formatsFor } from "@/lib/formats";

/**
 * Language of the current request: Amharic on /am/... addresses (header set by the
 * proxy), otherwise the visitor's saved choice (the EN | አማ switch). Logged-in
 * pages have no /am address; public pages with a saved Amharic choice are already
 * sent to their /am address by the proxy.
 */
export async function getLang(): Promise<Lang> {
  try {
    if ((await headers()).get(LANG_HEADER) === "am") return "am";
    return (await cookies()).get(LANG_COOKIE)?.value === "am" ? "am" : "en";
  } catch {
    return "en";
  }
}

/** t("English sentence") for server pages. */
export async function getT(): Promise<T> {
  return makeT(await getLang());
}

/** Amounts and dates in the page's language, for server pages. */
export async function getFormats() {
  return formatsFor(await getLang());
}
