/** Generic API envelopes shared by every module. */

export interface Paginated<T> {
  items: T[];
  page: number;
  page_size: number;
  total: number;
}

export interface PageParams {
  page?: number;
  page_size?: number;
  search?: string;
}

/** Error body the API returns for rejected scans and validation problems. */
export interface ApiError {
  code: string;
  message: string;
}

export type ScanFailureReason =
  | "invalid_token"
  | "expired_token"
  | "session_not_open"
  | "not_enrolled"
  | "already_recorded"
  | "late_not_allowed";

export type ScanResult =
  | { ok: true; record_id: string; scanned_at: string; late: boolean }
  | { ok: false; reason: ScanFailureReason; message: string };
