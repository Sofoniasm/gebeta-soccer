"use client";

import { useLang } from "./LangProvider";

/** The name next to the logo: white "Gebeta", green "Soccer"; in Amharic mode ገበታ + ሶከር. */
export function Wordmark({ className = "text-xl" }: { className?: string }) {
  const am = useLang() === "am";
  return (
    <span className={`${className} font-extrabold ${am ? "font-ethiopic whitespace-nowrap" : "tracking-[-0.03em]"}`}>
      <span className="bg-gradient-to-b from-white to-[#f2f3f5] bg-clip-text text-transparent">{am ? "ገበታ" : "Gebeta"}</span>
      <span className="bg-gradient-to-r from-lilac-soft via-lilac to-[#4fd11f] bg-clip-text text-transparent">{am ? "ሶከር" : "Soccer"}</span>
    </span>
  );
}
