import { format, isValid, parseISO } from "date-fns";

/** "15 Jan 2026, 14:30" — falls back to the raw value when the datetime cannot be parsed. */
export function formatDateTime(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy, HH:mm") : iso;
}
