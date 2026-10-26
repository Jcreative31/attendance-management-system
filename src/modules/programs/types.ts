import type { ProgramStatus } from "@/types/domain";

/** List filter: everything, or narrow to one lifecycle state. */
export type ProgramStatusFilter = ProgramStatus | "all";

/** Create/update payload. The threshold is a per-program setting (never hard-coded in components). */
export interface ProgramInput {
  name: string;
  description?: string;
  start_date: string; // ISO date (YYYY-MM-DD)
  end_date: string; // ISO date (YYYY-MM-DD)
  threshold_percent: number;
}
