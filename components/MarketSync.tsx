"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { MARKET_COOKIE } from "@/lib/i18n";

/**
 * Keeps the display cookie in step with the player's real market (set by them or by an admin),
 * so money reads in dollars for abroad players. Display only: the database decides who can play what.
 */
export function MarketSync({ market }: { market: "ETB" | "USD" }) {
  const router = useRouter();
  useEffect(() => {
    const has = new RegExp(`(?:^|; )${MARKET_COOKIE}=USD`).test(document.cookie);
    if ((market === "USD") === has) return;
    document.cookie = market === "USD" ? `${MARKET_COOKIE}=USD; path=/; max-age=31536000; samesite=lax` : `${MARKET_COOKIE}=; path=/; max-age=0; samesite=lax`;
    router.refresh();
  }, [market, router]);
  return null;
}
