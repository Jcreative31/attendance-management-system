/** Server-side action filter: the API matches by prefix (e.g. "attendance" → attendance.*). */
export const AUDIT_ACTION_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "all", label: "All actions" },
  { value: "attendance", label: "Attendance" },
  { value: "programs", label: "Programs" },
  { value: "sessions", label: "Sessions" },
  { value: "participants", label: "Participants" },
  { value: "certificates", label: "Certificates" },
  { value: "reports", label: "Reports" },
  { value: "users", label: "Users" },
  { value: "settings", label: "Settings" },
];

export type AuditActionFilter = (typeof AUDIT_ACTION_OPTIONS)[number]["value"];

/** List query params beyond PageParams. */
export interface AuditLogParams {
  page?: number;
  page_size?: number;
  search?: string;
  actor?: string;
  action?: AuditActionFilter;
}
