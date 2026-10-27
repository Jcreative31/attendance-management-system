/**
 * File → cells for the import upload step.
 * CSV/TXT is parsed in place; XLSX loads SheetJS lazily so the ~900 KB
 * library only enters the bundle of the page that uploads spreadsheets.
 * The file is read as UTF-8 (File.text) — ñ and other diacritics survive.
 */
import { parseCsvTable, type CsvTable } from "./utils";

const XLSX_EXT = /\.xlsx$/i;
const TEXT_EXT = /\.(csv|txt)$/i;

export function isSupportedFile(name: string): boolean {
  return XLSX_EXT.test(name) || TEXT_EXT.test(name);
}

/** Reads the first sheet of an XLSX (or a CSV) into headers + rows. */
export async function readSpreadsheet(file: File): Promise<CsvTable> {
  if (XLSX_EXT.test(file.name)) {
    const XLSX = await import("xlsx");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const sheet = sheetName ? workbook.Sheets[sheetName] : undefined;
    if (!sheet) return { headers: [], rows: [] };
    const matrix = XLSX.utils.sheet_to_json<string[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
    });
    const [headers = [], ...rows] = matrix.map((cells) =>
      cells.map((cell) => String(cell ?? "").trim())
    );
    return { headers, rows };
  }
  return parseCsvTable(await file.text());
}
