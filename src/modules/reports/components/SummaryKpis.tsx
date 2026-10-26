import { CircleCheck, CircleMinus, CircleX, TriangleAlert } from "lucide-react";
import { KpiCard } from "@/components/shared/KpiCard";
import type { ReportSummary } from "../types";

interface SummaryKpisProps {
  summary: ReportSummary;
  thresholdPercent: number;
}

/**
 * KPI row derived straight from the API summary:
 * at-or-above = eligible + on_track, below = below_threshold (final, program closed).
 */
export function SummaryKpis({ summary, thresholdPercent }: SummaryKpisProps) {
  const atOrAbove = summary.eligible + summary.on_track;
  return (
    <div role="group" aria-label="Eligibility summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <KpiCard
        label="At or above threshold"
        value={atOrAbove}
        icon={CircleCheck}
        tone="success"
        hint={`Threshold ${thresholdPercent}%`}
      />
      <KpiCard label="At risk" value={summary.at_risk} icon={TriangleAlert} tone="warning" />
      <KpiCard label="Cannot recover" value={summary.cannot_recover} icon={CircleX} tone="danger" />
      <KpiCard label="Below threshold (final)" value={summary.below_threshold} icon={CircleMinus} tone="danger" />
    </div>
  );
}
