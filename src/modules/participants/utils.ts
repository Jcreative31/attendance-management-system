import { format, isValid, parseISO } from "date-fns";
import type { ImportRow } from "./types";

/** "15 Jan 2026" — falls back to the raw value when the date cannot be parsed. */
export function formatDate(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy") : iso;
}

/** "15 Jan 2026, 09:30" for scanned_at timestamps. */
export function formatDateTime(iso: string): string {
  const date = parseISO(iso);
  return isValid(date) ? format(date, "d MMM yyyy, HH:mm") : iso;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Request failed";
}

// ---------------------------------------------------------------- CSV parsing

/** Splits a single CSV line, honouring quoted fields and doubled quotes. */
function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Parses pasted/uploaded CSV into rows keyed by the expected header
 * (full_name,email,phone,organization). Returns [] when there is no data line.
 */
export function parseCsv(text: string): ImportRow[] {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((l) => l.trim() !== "");
  if (lines.length < 2) return [];

  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = (name: string) => header.indexOf(name);

  const nameIdx = idx("full_name");
  const emailIdx = idx("email");
  const phoneIdx = idx("phone");
  const orgIdx = idx("organization");

  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row: ImportRow = {
      full_name: nameIdx >= 0 ? (cells[nameIdx] ?? "") : "",
      email: emailIdx >= 0 ? (cells[emailIdx] ?? "") : "",
    };
    if (phoneIdx >= 0 && cells[phoneIdx]) row.phone = cells[phoneIdx];
    if (orgIdx >= 0 && cells[orgIdx]) row.organization = cells[orgIdx];
    return row;
  });
}

/** Count of rows that carry the two required fields (server still validates). */
export function countValidRows(rows: ImportRow[]): number {
  return rows.filter((r) => r.full_name && r.email).length;
}
