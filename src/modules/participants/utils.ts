import { format, isValid, parseISO } from "date-fns";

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

/** Parsed spreadsheet cells: header names + raw data rows (UTF-8, BOM-stripped). */
export interface CsvTable {
  headers: string[];
  rows: string[][];
}

/**
 * State-machine CSV parser: honours quoted fields (including commas,
 * doubled quotes and newlines inside quotes), strips a UTF-8 BOM and
 * normalizes CRLF. Empty trailing lines are dropped.
 */
export function parseCsvTable(text: string): CsvTable {
  const clean = text.replace(/^\uFEFF/, "");
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const endCell = () => {
    row.push(cell.trim());
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((c) => c !== "")) table.push(row);
    row = [];
  };

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      endCell();
    } else if (ch === "\n") {
      endRow();
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  endRow();

  const [headers = [], ...rows] = table;
  return { headers, rows };
}

