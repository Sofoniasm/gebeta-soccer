/** The picture a player shares: their slip and invite link. Rendered to a PNG by next/og, so only simple flex layout. */

export interface ShareCardData {
  username: string;
  roundName: string;
  /** Before the first kickoff the scores are left off, so nobody can copy them. */
  hideScores: boolean;
  lines: { home: string; away: string; score: string; points: number | null }[];
  /** Points so far, once matches have been played. */
  total: number | null;
  /** "1,000 ETB" when this slip won. */
  won: string | null;
  inviteUrl: string;
  /** Set on the picture of a round's winner, sent to everyone who played. */
  winner?: { phone: string; avatar: string | null };
}

export const SHARE_CARD_SIZE = { width: 1080, height: 1350 };

export function ShareCardImage(d: ShareCardData) {
  const headline = d.won ? `WON ${d.won}` : d.total !== null ? `${d.total} points` : "My slip is in";
  const detail = d.winner && d.total !== null ? `${d.total} points · ${d.roundName}` : `${d.username} · ${d.roundName}`;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#0a0b0c", color: "#eef1ea", padding: 56 }}>
      <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>
        <span>Gebeta</span>
        <span style={{ color: "#8ff03c" }}>Soccer</span>
      </div>
      {d.winner && (
        <div style={{ display: "flex", alignItems: "center", marginTop: 24 }}>
          {d.winner.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
            <img src={d.winner.avatar} width={120} height={120} style={{ borderRadius: 60, objectFit: "cover" }} />
          ) : (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 120, height: 120, borderRadius: 60, background: "#8ff03c", color: "#0a0b0c", fontSize: 56, fontWeight: 700 }}>{d.username.slice(0, 1).toUpperCase()}</div>
          )}
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 28 }}>
            <div style={{ display: "flex", fontSize: 28, color: "#ffd83d", fontWeight: 700 }}>ROUND WINNER</div>
            <div style={{ display: "flex", fontSize: 48, fontWeight: 700 }}>{d.username}</div>
            <div style={{ display: "flex", fontSize: 30, color: "#a9b0a3" }}>{d.winner.phone}</div>
          </div>
        </div>
      )}
      <div style={{ display: "flex", marginTop: 28, fontSize: d.winner ? 64 : 84, fontWeight: 700, color: d.won ? "#ffd83d" : "#8ff03c" }}>{headline}</div>
      <div style={{ display: "flex", fontSize: 36, color: "#a9b0a3" }}>{detail}</div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: d.winner ? 20 : 36, flexGrow: 1 }}>
        {d.lines.map((l) => (
          <div key={`${l.home}-${l.away}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: d.winner ? 66 : 76, borderTop: "1px solid #23271f", fontSize: 32 }}>
            <div style={{ display: "flex", width: 370 }}>{l.home.slice(0, 20)}</div>
            <div style={{ display: "flex", justifyContent: "center", width: 140, fontWeight: 700 }}>{d.hideScores ? "? - ?" : l.score}</div>
            <div style={{ display: "flex", justifyContent: "flex-end", width: 370 }}>{l.away.slice(0, 20)}</div>
            <div style={{ display: "flex", justifyContent: "flex-end", width: 70, color: "#8ff03c" }}>{l.points ? `+${l.points}` : ""}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", background: "#8ff03c", color: "#0a0b0c", borderRadius: 28, padding: "24px 32px" }}>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>{d.winner ? "Play the next round" : "Can you beat my picks?"}</div>
        <div style={{ display: "flex", fontSize: 30 }}>{d.inviteUrl.replace(/^https?:\/\//, "")}</div>
        <div style={{ display: "flex", fontSize: 22 }}>18+ · Play responsibly</div>
      </div>
    </div>
  );
}
