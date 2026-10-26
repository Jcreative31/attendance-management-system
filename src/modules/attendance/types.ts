/** Module-local types for the attendance screens. */
import type { AttendanceMethod } from "@/types/domain";

/** Method filter on the records list ("all" shows every method). */
export type MethodFilter = "all" | AttendanceMethod;

/** Who the demo scan screen is scanning as (stands in for the participant login). */
export interface DemoParticipant {
  id: string;
  full_name: string;
  participant_code: string;
}

export interface ListAttendanceParams {
  page: number;
  page_size: number;
  search?: string;
  sessionId?: string;
  programId?: string;
  /** Omit for "all". */
  method?: Exclude<MethodFilter, "all">;
}

export interface ListSessionsParams {
  programId?: string;
  status?: "draft" | "open" | "closed";
  page?: number;
  pageSize?: number;
}

export interface ListParticipantsParams {
  search?: string;
  page?: number;
  pageSize?: number;
}

/** Outcome of one QR submission on the scan screen. */
export type ScanOutcome =
  | { ok: true; scannedAt: string; late: boolean }
  | { ok: false; message: string; /** Amber (already recorded / late cut-off) vs red. */ warning: boolean };

/** One entry of the device-local "recent scans" list (never contains tokens). */
export interface RecentScanEntry {
  id: string;
  at: string;
  ok: boolean;
}
