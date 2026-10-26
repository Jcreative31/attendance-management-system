import { format, isValid, parseISO } from "date-fns";

/** "26 Oct 2026" for issued_at timestamps; falls back to the raw value when unparseable. */
export function formatIssuedAt(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy") : iso;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Request failed";
}
