/**
 * Dashboard module types.
 * The summary counters are computed server-side (open programs, today's date);
 * the frontend only renders them — it never recomputes eligibility.
 */
export interface DashboardSummary {
  /** Programs with status "open". */
  active_programs: number;
  /** Sessions whose starts_at falls on today's date. */
  today_sessions: number;
  /** Attendance records scanned today. */
  scans_today: number;
  /** Participants currently at or above threshold across open programs. */
  eligible_participants: number;
  /** Participants at risk (or unable to recover) across open programs. */
  at_risk_participants: number;
  /** Sessions currently open for scanning. */
  open_sessions: number;
}
