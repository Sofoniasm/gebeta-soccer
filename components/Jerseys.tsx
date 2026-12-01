/**
 * Three GebetaSoccer shirts drawn in the site's own colours: our own artwork,
 * with no club badge, sponsor or player name. Sharp at any size.
 * No SVG ids, so it can appear more than once on a page.
 */
const SHIRTS = [
  { number: 7, body: "#7ef23b", sleeve: "#0f1210", trim: "#ffe12b", ink: "#0a0b0c" },
  { number: 10, body: "#ffe12b", sleeve: "#0f1210", trim: "#7ef23b", ink: "#0a0b0c" },
  { number: 9, body: "#15181a", sleeve: "#7ef23b", trim: "#ffe12b", ink: "#ffffff" },
];

function Shirt({ number, body, sleeve, trim, ink, className, name }: (typeof SHIRTS)[number] & { className: string; name: string }) {
  return (
    <svg viewBox="0 0 120 130" className={className}>
      {/* sleeves, with a cuff stripe */}
      <path d="M32 12 L4 30 L16 56 L32 48 Z" fill={sleeve} />
      <path d="M88 12 L116 30 L104 56 L88 48 Z" fill={sleeve} />
      <path d="M12 47.5 L16 56 L32 48 L30 39.5 Z" fill={trim} />
      <path d="M108 47.5 L104 56 L88 48 L90 39.5 Z" fill={trim} />
      {/* body */}
      <path d="M32 12 L46 7 Q60 22 74 7 L88 12 L90 44 L88 122 Q60 129 32 122 L30 44 Z" fill={body} stroke="#ffffff" strokeOpacity="0.28" strokeWidth="1.5" strokeLinejoin="round" />
      {/* collar and side stripes */}
      <path d="M46 7 Q60 22 74 7" fill="none" stroke={trim} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M35 58 L36 118 M85 58 L84 118" stroke={trim} strokeWidth="3" strokeLinecap="round" opacity="0.9" />
      <text x="60" y="45" textAnchor="middle" fontSize="7.2" fontWeight="800" letterSpacing="0.2" fill={ink}>{name}</text>
      <text x="60" y="98" textAnchor="middle" fontSize="48" fontWeight="800" fill={ink}>{number}</text>
    </svg>
  );
}

/** The middle shirt stands a little higher; the two others lean away from it. */
export function Jerseys({ className = "", shirt = "w-24", lang = "en" }: { className?: string; shirt?: string; lang?: "en" | "am" }) {
  const name = lang === "am" ? "ገበታሶከር" : "GEBETASOCCER";
  const lean = ["-rotate-6 translate-y-2", "z-10 -translate-y-1 scale-110", "rotate-6 translate-y-2"];
  return (
    <div className={`flex items-end justify-center ${className}`} aria-hidden="true">
      {SHIRTS.map((s, i) => (
        <Shirt key={s.number} {...s} name={name} className={`${shirt} ${lean[i]} drop-shadow-[0_10px_18px_rgba(0,0,0,0.6)]`} />
      ))}
    </div>
  );
}
