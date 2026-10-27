/**
 * Participants module types.
 * Contact data (email/phone) is masked server-side unless the viewer has
 * participants:reveal — these types describe what the API returns, they never
 * assume unmasked values are present.
 */

import type { IntakeField } from "./constants";

/** Create/update payload for a single participant. */
export interface ParticipantInput {
  full_name: string;
  email: string;
  phone?: string;
  organization?: string;
  /** Enroll the new participant into this program on create. */
  program_id?: string;
}

// ---------------------------------------------------------------- intake pipeline

/** A validated row as staged by the server — the commit writes exactly this. */
export interface IntakeRow {
  email: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  /** ISO date (YYYY-MM-DD). Masked in API responses unless revealable. */
  birthday: string;
  /** Normalized PH mobile: 09XXXXXXXXX. Masked unless revealable. */
  phone: string;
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
  /** Unrecognized spreadsheet columns, keyed by original header. */
  extra: Record<string, string> | null;
  source: "google_form";
  /** The sheet's Timestamp column, when mapped. */
  source_timestamp: string | null;
}

/** Per-field validation failure for one spreadsheet row (no raw values). */
export interface RowFieldError {
  field: string;
  message: string;
}

/** Explicit mapping of a column index to a target field (or "ignore"). */
export type ColumnMapping = Record<number, IntakeField | "ignore">;

export type DuplicateStrategy = "skip" | "update";

export type ImportBatchStatus =
  | "staged" // parsed + validated, not committed
  | "committing" // chunked background job in progress
  | "committed" // terminal: valid rows written
  | "cancelled"; // terminal: deleted before commit

/** Row-level outcome inside a batch (preview + rows endpoint). */
export type ImportRowStatus = "valid" | "duplicate" | "error";

/** A staged row as returned by GET /imports/:id/rows (sensitive fields masked). */
export interface ImportRowPreview {
  row_number: number;
  status: ImportRowStatus;
  full_name: string | null;
  /** Masked unless the viewer has participants:reveal. */
  email: string;
  province: string | null;
  municipality: string | null;
  representation: string | null;
  organization: string | null;
  /** Present when status is "error" or "duplicate" — never contains raw values. */
  message: string | null;
}

/** GET /imports/:id — batch status, counts and progress. */
export interface ImportBatch {
  id: string;
  program_id: string;
  program_name: string;
  file_name: string;
  uploaded_by: string;
  status: ImportBatchStatus;
  total_rows: number;
  valid_rows: number;
  duplicate_rows: number;
  error_rows: number;
  /** Rows already written by commit (chunk cursor). */
  committed_rows: number;
  /** Latest applied mapping (auto-matched on upload). */
  mapping: ColumnMapping;
  duplicate_strategy: DuplicateStrategy;
  created_at: string;
  committed_at: string | null;
}

/** POST /imports/:id/commit result (final counts after the job ran). */
export interface ImportCommitResult {
  batch: ImportBatch;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
}

/** POST /programs/:id/imports result — batch + what the server detected. */
export interface ImportUploadResult {
  batch: ImportBatch;
  /** Detected header names, in column order. */
  headers: string[];
}
