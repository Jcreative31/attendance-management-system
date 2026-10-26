/**
 * Single source of truth for attendance defaults (AGENTS.md domain rule:
 * the threshold is a setting, never a hard-coded literal in components).
 * The per-program value comes from the API; these are fallback defaults.
 */
export const DEFAULT_ATTENDANCE_THRESHOLD = 95;
export const DEFAULT_QR_ROTATION_SECONDS = 30;
export const DEFAULT_QR_GRACE_SECONDS = 10;

/** Ignore repeat submissions of the same QR token within this window. */
export const SCAN_DEDUPE_MS = 3000;

/** Display labels for the attendance method filter/badges. */
export const METHOD_LABELS: Record<"qr" | "staff_scan" | "manual", string> = {
  qr: "QR",
  staff_scan: "Staff scan",
  manual: "Manual",
};
