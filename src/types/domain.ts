/**
 * Shared domain types.
 * Mirrors the backend data model from the README Step 7 "Suggested data model".
 * The API is the source of truth for eligibility — these types only describe
 * what the API returns; the frontend never recomputes eligibility.
 */

export type ProgramStatus = "open" | "closed";
export type SessionStatus = "draft" | "open" | "closed";
export type AttendanceMethod = "qr" | "staff_scan" | "manual";

/**
 * Provisional statuses while the program is open (sessions can still be added),
 * final statuses once the program is closed.
 */
export type EligibilityStatus =
  | "on_track" // provisional, currently at or above threshold
  | "at_risk" // provisional, threshold still reachable but not currently met
  | "cannot_recover" // provisional, threshold no longer reachable
  | "eligible" // final (program closed), at or above threshold
  | "below_threshold" // final (program closed), below threshold
  | "no_sessions"; // zero counted sessions — show "—", never eligible

export interface Program {
  id: string;
  name: string;
  description: string | null;
  start_date: string; // ISO date
  end_date: string; // ISO date
  threshold_percent: number; // default 95, per-program setting
  status: ProgramStatus;
  session_count: number;
  participant_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProgramDetail extends Program {
  counted_sessions: number;
  eligible_count: number;
  at_risk_count: number;
}

export interface Session {
  id: string;
  program_id: string;
  program_name: string;
  title: string;
  venue: string | null; // optional hall label
  starts_at: string; // ISO datetime
  ends_at: string; // ISO datetime
  late_after: string | null; // ISO datetime — cut-off for late arrivals
  counts_toward_total: boolean;
  status: SessionStatus;
  scanned_count: number;
  enrolled_count: number;
  created_by: string;
  created_at: string;
}

/** Where a participant record came from. */
export type ParticipantSource = "google_form" | "manual";

export interface Participant {
  id: string;
  participant_code: string;
  full_name: string;
  /** Masked unless the user has participants:reveal (masking done server-side). */
  email: string;
  /** Masked unless revealable — normalized PH mobile (09XXXXXXXXX). */
  phone: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  /** Masked unless revealable — ISO date (YYYY-MM-DD). */
  birthday: string;
  gender: string;
  region: string;
  province: string;
  municipality: string;
  representation: string;
  /** Masked unless revealable. */
  facebook_url: string;
  organization: string | null;
  position: string | null;
  affiliations: string | null;
  /** Unrecognized import columns, keyed by original header. */
  extra: Record<string, string> | null;
  source: ParticipantSource;
  source_timestamp: string | null;
  /** Program ids the participant is enrolled in. */
  program_ids: string[];
  created_at: string;
}

export interface ParticipantAttendance {
  participant_id: string;
  program_id: string;
  program_name: string;
  counted_sessions: number;
  attended: number;
  /** Precomputed by the API as an exact fraction; UI only displays. */
  percent: number | null; // null when counted_sessions === 0
  status: EligibilityStatus;
  threshold_percent: number;
}

export interface ParticipantDetail extends Participant {
  attendance: ParticipantAttendance[];
}

export interface AttendanceRecord {
  id: string;
  session_id: string;
  session_title: string;
  program_id: string;
  participant_id: string;
  participant_code: string;
  participant_name: string;
  scanned_at: string;
  method: AttendanceMethod;
  late: boolean;
  correction_reason: string | null;
  recorded_by: string | null;
}

export interface Certificate {
  id: string;
  program_id: string;
  program_name: string;
  participant_id: string;
  participant_code: string;
  participant_name: string;
  verification_code: string;
  issued_at: string | null;
  issued_by: string | null;
  revoked_at: string | null;
  status: "issued" | "revoked";
}

/** Public payload of the certificate verify page — no extra personal data. */
export interface CertificateVerification {
  valid: boolean;
  full_name?: string;
  program_name?: string;
  issued_at?: string;
}

export interface AuditEvent {
  id: string;
  actor: string;
  action: string; // e.g. attendance.scan, programs.close, participants.reveal
  resource: string;
  resource_id: string | null;
  at: string;
  detail: string | null;
}

export type RoleName = "admin" | "organizer" | "scanner" | "viewer" | "participant";

export interface Role {
  id: string;
  name: RoleName;
  label: string;
  permissions: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: RoleName;
  permissions: string[];
}

export interface AppSettings {
  default_threshold_percent: number;
  qr_rotation_seconds: number;
  qr_grace_seconds: number;
  late_rule: "cut_off" | "always_accept";
  certificate_template: string;
}
