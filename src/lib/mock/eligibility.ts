/**
 * Mirrors the API-side eligibility math (README Step 9, AGENTS.md domain rules).
 * The frontend never computes eligibility for display decisions — this file only
 * exists because the mock API *is* the server in dev.
 *
 * Uses exact integer arithmetic: eligible iff attended * 100 >= threshold * counted.
 * 94.9% is never rounded up to 95%.
 */
import type { EligibilityStatus } from "@/types/domain";
import { db, isEnrolled } from "./db";

export interface AttendanceSummary {
  counted_sessions: number;
  attended: number;
  percent: number | null; // exact, one decimal; null when no counted sessions
  status: EligibilityStatus;
}

export function summarize(programId: string, participantId: string): AttendanceSummary {
  const program = db.programs.find((p) => p.id === programId);
  const sessions = db.sessions.filter((s) => s.program_id === programId && s.counts_toward_total);
  const counted = sessions.length;
  const attended = db.attendance.filter(
    (a) => a.program_id === programId && a.participant_id === participantId && sessions.some((s) => s.id === a.session_id)
  ).length;

  if (!program || counted === 0) {
    return { counted_sessions: counted, attended, percent: null, status: "no_sessions" };
  }

  const threshold = program.threshold_percent;
  const percent = Math.round((attended / counted) * 1000) / 10;
  const meetsNow = attended * 100 >= threshold * counted;

  if (program.status === "closed") {
    return { counted_sessions: counted, attended, percent, status: meetsNow ? "eligible" : "below_threshold" };
  }

  // Provisional: sessions can still be added, so statuses are provisional.
  if (meetsNow) return { counted_sessions: counted, attended, percent, status: "on_track" };

  // Sessions not yet closed are still attendable (open + draft).
  const remaining = sessions.filter((s) => s.status !== "closed").length;
  const reachable = (attended + remaining) * 100 >= threshold * counted;
  return { counted_sessions: counted, attended, percent, status: reachable ? "at_risk" : "cannot_recover" };
}

export function enrolledParticipants(programId: string) {
  return db.enrollments
    .filter((e) => e.program_id === programId)
    .map((e) => db.participants.find((p) => p.id === e.participant_id)!)
    .filter(Boolean);
}

export function isParticipantEnrolled(programId: string, participantId: string): boolean {
  return isEnrolled(programId, participantId);
}
