/**
 * Participants module types.
 * Contact data (email/phone) is masked server-side unless the viewer has
 * participants:reveal — these types describe what the API returns, they never
 * assume unmasked values are present.
 */

/** A single CSV row after parsing (header: full_name,email,phone,organization). */
export interface ImportRow {
  full_name: string;
  email: string;
  phone?: string;
  organization?: string;
}

/** Create/update payload for a single participant. */
export interface ParticipantInput {
  full_name: string;
  email: string;
  phone?: string;
  organization?: string;
  /** Enroll the new participant into this program on create. */
  program_id?: string;
}

/** POST /participants/import body — a parsed CSV plus the target program. */
export interface ImportRequest {
  program_id: string;
  rows: ImportRow[];
}

/** POST /participants/import returns a job id to poll. */
export interface ImportJobAccepted {
  job_id: string;
}
