/**
 * Column mapping for the Application Form import.
 * Headers are auto-matched case-insensitively against the known sheet
 * questions (aliases included); unknown columns default to `extra` rather
 * than failing, per the branch-flexible form. The user can override any
 * target in the Map step — this module never guesses twice.
 */
import { INTAKE_FIELDS, type IntakeField } from "./constants";
import type { ColumnMapping } from "./types";
import type { MappedRowValues } from "./validation";

/** Header aliases → intake field. Keys are normalized (see normalizeHeader). */
const HEADER_ALIASES: Record<string, IntakeField> = {
  email: "email",
  "email address": "email",
  "first name": "first_name",
  firstname: "first_name",
  "given name": "first_name",
  "middle name": "middle_name",
  middlename: "middle_name",
  "middle initial": "middle_name",
  "last name": "last_name",
  lastname: "last_name",
  surname: "last_name",
  "family name": "last_name",
  birthday: "birthday",
  bday: "birthday",
  "birth date": "birthday",
  birthdate: "birthday",
  "date of birth": "birthday",
  phone: "phone",
  "phone number": "phone",
  mobile: "phone",
  "mobile number": "phone",
  "contact number": "phone",
  gender: "gender",
  sex: "gender",
  region: "region",
  province: "province",
  municipality: "municipality",
  "municipality / city": "municipality",
  "municipality/city": "municipality",
  "city / municipality": "municipality",
  city: "municipality",
  representation: "representation",
  facebook: "facebook_url",
  "facebook link": "facebook_url",
  "facebook url": "facebook_url",
  "facebook profile link": "facebook_url",
  "fb link": "facebook_url",
  company: "organization",
  "company / organization": "organization",
  "company/organization": "organization",
  organization: "organization",
  organisation: "organization",
  position: "position",
  designation: "position",
  "position / designation": "position",
  "position/designation": "position",
  affiliations: "affiliations",
  "community organizations": "affiliations",
  "other community organizations / affiliations": "affiliations",
  timestamp: "source_timestamp",
  "date submitted": "source_timestamp",
};

/** Lowercase, collapse whitespace, strip surrounding punctuation/colon. */
export function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.:]+$/, "")
    .trim();
}

/**
 * Auto-matches headers to fields. A field already claimed by an earlier
 * column stays unmapped (→ extra), so duplicate columns never silently
 * overwrite each other.
 */
export function autoMapColumns(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const claimed = new Set<IntakeField>();
  headers.forEach((header, index) => {
    const field = HEADER_ALIASES[normalizeHeader(header)];
    if (!field || claimed.has(field)) return;
    claimed.add(field);
    mapping[index] = field;
  });
  return mapping;
}

/** A mapped cell view of one spreadsheet row. */
export interface AppliedRow {
  values: MappedRowValues;
  extra: Record<string, string>;
}

/** Empty values for every field — mapping may legitimately omit columns. */
function emptyValues(): MappedRowValues {
  return Object.fromEntries(INTAKE_FIELDS.map((field) => [field, ""])) as MappedRowValues;
}

/**
 * Applies a mapping to one row of cells. Explicit "ignore" columns are
 * dropped; unmapped columns go to `extra` keyed by their original header.
 * First occurrence wins when two columns target the same field.
 */
export function applyMapping(cells: string[], headers: string[], mapping: ColumnMapping): AppliedRow {
  const values = emptyValues();
  const extra: Record<string, string> = {};

  cells.forEach((cell, index) => {
    const target = mapping[index];
    if (target === "ignore") return;
    if (target) {
      if (!values[target]) values[target] = cell;
      return;
    }
    const header = headers[index] ?? `column_${index + 1}`;
    if (cell !== "" && !(header in extra)) extra[header] = cell;
  });

  return { values, extra };
}

// ---------------------------------------------------------------- saved mapping

/** Client-side memory of the last mapping used per program (localStorage). */
const SAVED_MAPPING_PREFIX = "myc.import.mapping.";

export function loadSavedMapping(programId: string): ColumnMapping | null {
  try {
    const raw = localStorage.getItem(SAVED_MAPPING_PREFIX + programId);
    return raw ? (JSON.parse(raw) as ColumnMapping) : null;
  } catch {
    return null; // private mode / disabled storage — just auto-match again
  }
}

export function saveMapping(programId: string, mapping: ColumnMapping): void {
  try {
    localStorage.setItem(SAVED_MAPPING_PREFIX + programId, JSON.stringify(mapping));
  } catch {
    // private mode / quota — the mapping still applies to this upload
  }
}
