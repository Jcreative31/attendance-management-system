import { cn } from "@/lib/utils";
import type { ReportSummary } from "../types";

interface Segment {
  key: keyof ReportSummary;
  label: string;
  className: string;
}

/** Status palette mirrors StatusBadge: green = at/above, amber = at risk, red = below. */
const SEGMENTS: Segment[] = [
  { key: "eligible", label: "Eligible", className: "bg-success" },
  { key: "on_track", label: "On track", className: "bg-success/60" },
  { key: "at_risk", label: "At risk", className: "bg-warning" },
  { key: "cannot_recover", label: "Cannot recover", className: "bg-destructive/60" },
  { key: "below_threshold", label: "Below threshold", className: "bg-destructive" },
  { key: "no_sessions", label: "No sessions", className: "bg-muted-foreground/40" },
];

/** Compact distribution bar built from plain divs — no chart library. */
export function DistributionBar({ summary }: { summary: ReportSummary }) {
  const total = SEGMENTS.reduce((sum, s) => sum + summary[s.key], 0);
  if (total === 0) return null;

  return (
    <div role="group" aria-label="Status distribution" className="flex flex-col gap-1.5">
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {SEGMENTS.filter((s) => summary[s.key] > 0).map((s) => (
          <div
            key={s.key}
            className={cn("h-full", s.className)}
            style={{ width: `${(summary[s.key] / total) * 100}%` }}
            title={`${s.label}: ${summary[s.key]}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {SEGMENTS.map((s) => (
          <span key={s.key} className="flex items-center gap-1">
            <span className={cn("size-2 rounded-full", s.className)} aria-hidden="true" />
            {s.label} {summary[s.key]}
          </span>
        ))}
      </div>
    </div>
  );
}
