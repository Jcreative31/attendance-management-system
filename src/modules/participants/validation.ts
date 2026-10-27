/**
 * Row validation for the Application Form import — shared by the client-side
 * preview and the (mock) server, so both report identical errors.
 *
 * Rules: TRIM + collapse whitespace everywhere; names get Title Case only when
 * the source is ALL-CAPS or all-lowercase (mixed case and ñ are never altered);
 * phone normalized to 09XXXXXXXXX; birthday strictly MM/DD/YYYY or ISO;
 * province from the closed list; facebook.com links only (never fetched).
 * Conditional branch: representation = Young Professional requires
 * organization + position. Unmapped columns land in `extra`, never fatal.
 */
import { z } from "zod";
import {
  AGE_MAX,
  AGE_MIN,
  GENDERS,
  ORGANIZATION_REQUIRED_FOR,
  PROVINCES,
  type IntakeField,
} from "./constants";
import type { IntakeRow, RowFieldError } from "./types";

// ---------------------------------------------------------------- normalizers

/** Trim and collapse internal whitespace runs to single spaces. */
export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** True when every letter in the string is uppercase (needs Title Case). */
function isAllCaps(value: string): boolean {
  return /\p{L}/u.test(value) && value === value.toUpperCase();
}

/** True when every letter in the string is lowercase (needs Title Case). */
function isAllLower(value: string): boolean {
  return /\p{L}/u.test(value) && value === value.toLowerCase();
}

/**
 * Title-Cases a name only when the source is all-caps or all-lowercase.
 * Mixed case passes through untouched; ñ/other diacritics are preserved and
 * apostrophes/hyphens restart the capital ("O'CONNER" → "O'Conner").
 */
export function normalizeName(value: string): string {
  const text = collapseWhitespace(value);
  if (!isAllCaps(text) && !isAllLower(text)) return text;
  return text
    .split(/\s+/)
    .map((word) =>
      word
        .split(/(['’-])/)
        .map((segment, index) =>
          // keep the apostrophe/hyphen itself; capitalize each letter-run around it
          index % 2 === 1 ? segment : segment.charAt(0).toLocaleUpperCase("en") + segment.slice(1).toLocaleLowerCase("en")
        )
        .join("")
    )
    .join(" ");
}

export type NormalizeResult<T> = { ok: true; value: T } | { ok: false; reason: string };

/**
 * Strips spaces/dashes/parens and a +63 (or bare 63) country prefix, then
 * requires the PH mobile shape 09XXXXXXXXX. Anything else is rejected.
 */
export function normalizePhone(raw: string): NormalizeResult<string> {
  let phone = raw.replace(/[\s\-()]/g, "");
  if (!phone) return { ok: false, reason: "empty" };
  if (phone.startsWith("+63")) phone = `0${phone.slice(3)}`;
  else if (/^639\d{9}$/.test(phone)) phone = `0${phone.slice(2)}`;
  if (!/^09\d{9}$/.test(phone)) return { ok: false, reason: "format" };
  return { ok: true, value: phone };
}

type BirthdayReason = "empty" | "ambiguous" | "invalid_format" | "invalid_date" | "future" | "age";
export type BirthdayResult = { ok: true; iso: string } | { ok: false; reason: BirthdayReason };

/** Rejects years before 1900 — Date() silently rolls garbage like "0/0/0" over. */
const MIN_YEAR = 1900;

/**
 * Parses a birthday defensively. Accepts the form's MM/DD/YYYY (with or
 * without leading zeros) and ISO YYYY-MM-DD (Sheets date export). A first
 * component above 12 proves DD/MM ordering → ambiguous, rejected. Trailing
 * time parts (Sheets exports "1/15/2000 0:00:00") are dropped.
 */
export function parseBirthday(raw: string, today: Date = new Date()): BirthdayResult {
  const text = collapseWhitespace(raw).split(/[T\s]/)[0] ?? "";
  if (!text) return { ok: false, reason: "empty" };

  let year: number;
  let month: number;
  let day: number;

  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (us) {
    month = Number(us[1]);
    day = Number(us[2]);
    year = Number(us[3]);
    // 13/02/2000 cannot be MM/DD — it is a DD/MM export. Ambiguous, reject.
    if (month > 12) return { ok: false, reason: "ambiguous" };
  } else if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else {
    return { ok: false, reason: "invalid_format" };
  }

  if (year < MIN_YEAR || month < 1 || day < 1) return { ok: false, reason: "invalid_date" };
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return { ok: false, reason: "invalid_date" }; // e.g. 02/30/2000
  }

  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDate = today.getDate();
  const todayUtc = Date.UTC(todayYear, todayMonth, todayDate);
  if (date.getTime() > todayUtc) return { ok: false, reason: "future" };

  let age = todayYear - date.getUTCFullYear();
  const hadBirthday =
    todayMonth > date.getUTCMonth() ||
    (todayMonth === date.getUTCMonth() && todayDate >= date.getUTCDate());
  if (!hadBirthday) age -= 1;
  if (age < AGE_MIN || age > AGE_MAX) return { ok: false, reason: "age" };

  return {
    ok: true,
    iso: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
  };
}

/** Case-insensitive "Male"/"Female" → canonical display value. */
export function normalizeGender(raw: string): NormalizeResult<string> {
  const text = collapseWhitespace(raw);
  const match = GENDERS.find((g) => g.toLowerCase() === text.toLowerCase());
  return match ? { ok: true, value: match } : { ok: false, reason: "value" };
}

/** Province must be one of the eight allowed values (case-insensitive). */
export function normalizeProvince(raw: string): NormalizeResult<string> {
  const text = collapseWhitespace(raw);
  const match = PROVINCES.find((p) => p.toLowerCase() === text.toLowerCase());
  return match ? { ok: true, value: match } : { ok: false, reason: "value" };
}

/** http(s) URL on facebook.com (or a subdomain). Never fetched. */
export function normalizeFacebookUrl(raw: string): NormalizeResult<string> {
  const text = collapseWhitespace(raw);
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, reason: "format" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, reason: "format" };
  const host = url.hostname.toLowerCase();
  if (host !== "facebook.com" && !host.endsWith(".facebook.com")) return { ok: false, reason: "format" };
  return { ok: true, value: text };
}

/** Loose email shape check + lowercase (identity key comparisons). */
export function normalizeEmail(raw: string): NormalizeResult<string> {
  const text = collapseWhitespace(raw).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)) return { ok: false, reason: "format" };
  return { ok: true, value: text };
}

// ---------------------------------------------------------------- field errors

const PHONE_MESSAGES: Record<string, string> = {
  empty: "Phone number is required",
  format: "Phone must be a PH mobile number like 09XXXXXXXXX",
};

const BIRTHDAY_MESSAGES: Record<BirthdayReason, string> = {
  empty: "Birthday is required",
  ambiguous: "Ambiguous date: expected MM/DD/YYYY (found day/month order)",
  invalid_format: "Use MM/DD/YYYY or YYYY-MM-DD",
  invalid_date: "Not a real calendar date",
  future: "Birthday cannot be in the future",
  age: `Age must be between ${AGE_MIN} and ${AGE_MAX}`,
};

// ---------------------------------------------------------------- row schema

/** Every IntakeField present as a raw string (missing cells are ""). */
export type MappedRowValues = Record<IntakeField, string>;

const stringField = (label: string, normalize: (v: string) => string = collapseWhitespace) =>
  z.string().transform((value, ctx) => {
    const text = normalize(value);
    if (!text) {
      ctx.addIssue({ code: "custom", message: `${label} is required` });
      return "";
    }
    return text;
  });

const optionalField = z.string().transform((value) => {
  const text = collapseWhitespace(value);
  return text.length > 0 ? text : null;
});

export const intakeRowSchema = z
  .object({
    email: z.string().transform((value, ctx) => {
      if (!collapseWhitespace(value)) {
        ctx.addIssue({ code: "custom", message: "Email is required" });
        return "";
      }
      const result = normalizeEmail(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: "Enter a valid email address" });
        return "";
      }
      return result.value;
    }),
    first_name: stringField("First name", normalizeName),
    middle_name: optionalField,
    last_name: stringField("Last name", normalizeName),
    birthday: z.string().transform((value, ctx) => {
      const result = parseBirthday(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: BIRTHDAY_MESSAGES[result.reason] });
        return "";
      }
      return result.iso;
    }),
    phone: z.string().transform((value, ctx) => {
      const result = normalizePhone(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: PHONE_MESSAGES[result.reason] ?? PHONE_MESSAGES.format });
        return "";
      }
      return result.value;
    }),
    gender: z.string().transform((value, ctx) => {
      const result = normalizeGender(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: value.trim() ? "Gender must be Male or Female" : "Gender is required" });
        return "";
      }
      return result.value;
    }),
    region: stringField("Region"),
    province: z.string().transform((value, ctx) => {
      const result = normalizeProvince(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: value.trim() ? "Province is not on the allowed list" : "Province is required" });
        return "";
      }
      return result.value;
    }),
    municipality: stringField("Municipality / City"),
    representation: stringField("Representation"),
    facebook_url: z.string().transform((value, ctx) => {
      const result = normalizeFacebookUrl(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: result.reason === "empty" ? "Facebook link is required" : "Enter a valid https://facebook.com link" });
        return "";
      }
      return result.value;
    }),
    organization: optionalField,
    position: optionalField,
    affiliations: optionalField,
    source_timestamp: optionalField,
  })
  .superRefine((row, ctx) => {
    // The Young Professional branch of the form asks for these two extra fields.
    const needsOrganization = ORGANIZATION_REQUIRED_FOR.includes(row.representation.toLowerCase());
    if (!needsOrganization) return;
    if (!row.organization) {
      ctx.addIssue({ code: "custom", path: ["organization"], message: "Organization is required for Young Professional" });
    }
    if (!row.position) {
      ctx.addIssue({ code: "custom", path: ["position"], message: "Position is required for Young Professional" });
    }
  });

// ---------------------------------------------------------------- validation

export type RowValidationResult =
  | { ok: true; row: IntakeRow }
  | { ok: false; errors: RowFieldError[] };

/**
 * Validates one mapped row (raw strings in, normalized IntakeRow out).
 * Unmapped/extra columns are passed through untouched into `extra`.
 */
export function validateRow(
  values: MappedRowValues,
  extra: Record<string, string> = {}
): RowValidationResult {
  const parsed = intakeRowSchema.safeParse(values);
  const extraEntries = Object.entries(extra).filter(([, v]) => v !== "");

  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        field: String(issue.path[0] ?? "row"),
        message: issue.message,
      })),
    };
  }

  return {
    ok: true,
    row: {
      ...parsed.data,
      extra: extraEntries.length > 0 ? Object.fromEntries(extraEntries) : null,
      source: "google_form",
    },
  };
}

/** Validates many rows; returns per-row results keyed by 1-based row number. */
export function validateRows(
  rows: Array<{ values: MappedRowValues; extra: Record<string, string> }>
): RowValidationResult[] {
  return rows.map(({ values, extra }) => validateRow(values, extra));
}
