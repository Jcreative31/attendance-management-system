import { format, isValid, parseISO } from "date-fns";

/** "26 Oct 2026, 09:00" — falls back to the raw value when the datetime cannot be parsed. */
function formatDateTimeOrRaw(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy, HH:mm") : iso;
}

/** Compact "26 Oct 2026, 09:00 – 11:00" (same day) or a full two-datetime range. */
export function formatSessionTime(startsAt: string, endsAt: string): string {
  const start = parseISO(startsAt);
  const end = parseISO(endsAt);
  if (!isValid(start) || !isValid(end)) return `${startsAt} – ${endsAt}`;
  const sameDay = start.toDateString() === end.toDateString();
  return sameDay
    ? `${format(start, "d MMM yyyy, HH:mm")} – ${format(end, "HH:mm")}`
    : `${format(start, "d MMM yyyy, HH:mm")} – ${format(end, "d MMM yyyy, HH:mm")}`;
}

/** Single datetime for KPIs/details. */
export function formatDateTime(iso: string): string {
  return formatDateTimeOrRaw(iso);
}

/** ISO datetime → value for `<input type="datetime-local">` (local time). */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = parseISO(iso);
  if (!isValid(d)) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `<input type="datetime-local">` value → ISO datetime for the API. */
export function localInputToIso(value: string): string {
  return new Date(value).toISOString();
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Request failed";
}

export const METHOD_LABELS: Record<string, string> = {
  qr: "QR scan",
  staff_scan: "Staff scan",
  manual: "Manual",
};
