import { format, isValid, parseISO } from "date-fns";

/** True when the ISO datetime falls on today's local date. */
export function isToday(iso: string): boolean {
  const date = parseISO(iso);
  return isValid(date) && date.toDateString() === new Date().toDateString();
}

/** Compact "09:00 – 11:00" local time range; falls back to the raw values. */
export function formatTimeRange(startsAt: string, endsAt: string): string {
  const start = parseISO(startsAt);
  const end = parseISO(endsAt);
  if (!isValid(start) || !isValid(end)) return `${startsAt} – ${endsAt}`;
  return `${format(start, "HH:mm")} – ${format(end, "HH:mm")}`;
}

/** "1 Oct 2026 – 31 Oct 2026"; falls back to the raw values when unparseable. */
export function formatDateRange(start: string, end: string): string {
  const s = parseISO(start);
  const e = parseISO(end);
  const one = (d: Date, raw: string) => (isValid(d) ? format(d, "d MMM yyyy") : raw);
  return `${one(s, start)} – ${one(e, end)}`;
}

/** Localized header sub-line for today, e.g. "Monday, October 26, 2026". */
export function todayLabel(): string {
  return new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}
