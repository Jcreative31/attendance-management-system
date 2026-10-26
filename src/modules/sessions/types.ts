import type { SessionStatus } from "@/types/domain";

/** List filter: everything, or narrow to one lifecycle state. */
export type SessionStatusFilter = SessionStatus | "all";

/** Payload for POST /sessions — the program is chosen at creation time. */
export interface CreateSessionInput {
  program_id: string;
  title: string;
  venue?: string | null;
  starts_at: string; // ISO datetime
  ends_at: string; // ISO datetime
  late_after?: string | null; // ISO datetime
  counts_toward_total: boolean;
}

/** Payload for PUT /sessions/:id — everything optional; program is immutable. */
export interface UpdateSessionInput {
  title?: string;
  venue?: string | null;
  starts_at?: string;
  ends_at?: string;
  late_after?: string | null;
  counts_toward_total?: boolean;
}

/** GET /sessions/:id/token — tokens are generated ONLY by the API. */
export interface SessionTokenResponse {
  token: string;
  expires_at: string; // ISO datetime
  rotation_seconds: number;
}

/** GET /sessions/:id/scan-count — live projector counter (no personal data). */
export interface ScanCount {
  scanned: number;
  total: number;
}
