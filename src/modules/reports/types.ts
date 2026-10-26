/**
 * Report payload types.
 * Percentages and eligibility statuses are computed server-side and arrive as
 * exact values — the UI only displays them (94.9% is never shown as 95%).
 */
import type { EligibilityStatus } from "@/types/domain";

/** Tab identifier, also sent as `report` to GET /reports/export. */
export type ReportTab = "by-program" | "below-threshold";

export interface ReportRow {
  participant_code: string;
  full_name: string;
  organization: string | null;
  counted_sessions: number;
  attended: number;
  /** Exact API value; null when the participant has no counted sessions. */
  percent: number | null;
  status: EligibilityStatus;
}

/** Buckets cover every enrolled participant, even when `rows` is capped. */
export interface ReportSummary {
  on_track: number;
  at_risk: number;
  cannot_recover: number;
  eligible: number;
  below_threshold: number;
  no_sessions: number;
}

/** Program reference returned alongside the by-program report. */
export interface ReportProgramRef {
  id: string;
  name: string;
  threshold_percent: number;
  status: "open" | "closed";
}

export interface ByProgramReport {
  program: ReportProgramRef;
  summary: ReportSummary;
  /** Capped at 500 rows server-side; `summary` still counts everyone. */
  rows: ReportRow[];
}
