import { format, isValid, parseISO } from "date-fns";

/** "15 Jan 2026" — falls back to the raw value when the date cannot be parsed. */
export function formatDate(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy") : iso;
}

export function formatDateRange(start: string, end: string): string {
  return `${formatDate(start)} – ${formatDate(end)}`;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Request failed";
}
