/** Status badge for a collector batch. "Partially approved" = approved, but some lines were not credited. */
export type BatchBadge = { label: string; tone: "wait" | "ok" | "partial" | "bad" | "open" };

export function batchBadge(status: string, lines: { status: string }[]): BatchBadge {
  if (status === "draft") return { label: "Open", tone: "open" };
  if (status === "submitted") return { label: "Pending admin", tone: "wait" };
  if (status === "rejected") return { label: "Rejected", tone: "bad" };
  const skipped = lines.filter((l) => l.status === "skipped").length;
  if (status === "approved" && skipped > 0) return { label: "Partially approved", tone: "partial" };
  if (status === "approved") return { label: "Fully approved", tone: "ok" };
  return { label: status, tone: "open" };
}

export const badgeClass: Record<BatchBadge["tone"], string> = {
  wait: "bg-amber-400/15 text-amber-200",
  ok: "bg-emerald-400/15 text-emerald-200",
  partial: "bg-sky-400/15 text-sky-200",
  bad: "bg-rose-400/15 text-rose-200",
  open: "bg-white/10 text-white",
};
