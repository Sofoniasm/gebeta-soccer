"use client";

import { useEffect } from "react";
import { initDataFromUrl, waitForWebApp } from "@/lib/tma";
import { cameFrom } from "@/lib/came-from";

const ID_KEY = "gs_visitor";
const SENT_KEY = "gs_visit_sent";

/** Counts this browser once a day, with a random code (no personal details). Shows nothing. */
export function VisitBeacon() {
  useEffect(() => {
    const inTelegramNow = Boolean(initDataFromUrl()); // read before the address changes
    const from = cameFrom(window.location.search, document.referrer, window.location.hostname);
    waitForWebApp(3000).then((app) => {
      try {
        const source = app || inTelegramNow ? "miniapp" : "web";
        const stamp = `${new Date().toISOString().slice(0, 10)} ${source}`;
        if (localStorage.getItem(SENT_KEY) === stamp) return;
        let id = localStorage.getItem(ID_KEY);
        if (!id) {
          id = crypto.randomUUID();
          localStorage.setItem(ID_KEY, id);
        }
        localStorage.setItem(SENT_KEY, stamp);
        fetch("/api/visit", { method: "POST", body: JSON.stringify({ id, source, from: source === "miniapp" ? "telegram" : from }), keepalive: true }).catch(() => {});
      } catch {
        /* private mode or an old phone: not counted */
      }
    });
  }, []);
  return null;
}
