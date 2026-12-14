"use client";

import { useState } from "react";
import { useT } from "@/components/LangProvider";

const pill = "rounded-full px-4 py-2 text-xs font-extrabold uppercase tracking-wider";

/** Share a picture of one of your slips, with your invite link. */
export function ShareSlip({ slipId, inviteUrl }: { slipId: number; inviteUrl: string }) {
  const tr = useT();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const src = `/api/share-card/${slipId}`;

  async function share() {
    setBusy(true);
    setNote("");
    try {
      const res = await fetch(src, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const file = new File([await res.blob()], "gebetasoccer-slip.png", { type: "image/png" });
      const data = { files: [file], text: `${tr("Can you beat my picks?")} ${inviteUrl}` };
      if (navigator.canShare?.(data)) {
        await navigator.share(data);
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file);
        a.download = file.name;
        a.click();
        URL.revokeObjectURL(a.href);
        setNote(tr("Picture saved. Post it with your invite link."));
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") setNote(tr("Could not make the picture. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={share} disabled={busy} className={`${pill} bg-lilac text-ink disabled:opacity-60`}>
        📤 {tr(busy ? "Making the picture…" : "Share my slip")}
      </button>
      <a href={src} target="_blank" rel="noreferrer" className={`${pill} border border-white/15 text-mist hover:text-white`}>
        {tr("Open picture")}
      </a>
      <a
        href={`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(tr("Can you beat my picks?"))}`}
        target="_blank"
        rel="noreferrer"
        className={`${pill} border border-white/15 text-mist hover:text-white`}
      >
        {tr("Send link on Telegram")}
      </a>
      {note && <p className="w-full text-xs text-mist">{note}</p>}
    </div>
  );
}
