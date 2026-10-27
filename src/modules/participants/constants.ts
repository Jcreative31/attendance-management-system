/**
 * Import intake constants (MYC 2026 Application Form pipeline).
 * Everything configurable lives here — provinces, the conditional Young
 * Professional branch rule, chunking and retention. The backend must mirror
 * these rules (see docs/import-api.md); nothing here is a security boundary.
 */

/** Allowed values for the Province column (closed list per the form). */
export const PROVINCES = [
  "Davao del Sur",
  "Davao Occidental",
  "Maguindanao del Norte",
  "Maguindanao del Sur",
  "North Cotabato",
  "South Cotabato",
  "Sarangani",
  "Sultan Kudarat",
] as const;

/** Gender column accepts exactly these two values (form options). */
export const GENDERS = ["Male", "Female"] as const;

/**
 * Known Representation values, shown as a hint list only. Other form branches
 * add values we do not know yet, so representation is validated as
 * required free text — never as a closed enum.
 */
export const REPRESENTATION_HINTS = [
  "Young Professional",
  "Student",
  "Out-of-School Youth",
  "Educator",
  "Government Employee",
  "NGO / Civil Society",
] as const;

/**
 * Representation values (compared case-insensitively) that make
 * organization + position required by the form's conditional branch.
 */
export const ORGANIZATION_REQUIRED_FOR = ["young professional"];

/** Commit processes this many rows per chunk so each Vercel invocation stays short. */
export const IMPORT_CHUNK_SIZE = 100;

/**
 * Days an ImportRowError keeps its raw_row after the batch is closed.
 * 0 = purge immediately when the batch is committed or cancelled (RA 10173
 * data-minimisation default).
 */
export const RAW_ROW_RETENTION_DAYS = 0;

/** Sensible bounds for the birthday check — reject nonsense, not opinion. */
export const AGE_MIN = 5;
export const AGE_MAX = 110;

/** Uploads larger than this are rejected before any parsing (bytes). */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** Every mappable column target. "ignore" is a valid explicit target too. */
export const INTAKE_FIELDS = [
  "email",
  "first_name",
  "middle_name",
  "last_name",
  "birthday",
  "phone",
  "gender",
  "region",
  "province",
  "municipality",
  "representation",
  "facebook_url",
  "organization",
  "position",
  "affiliations",
  "source_timestamp",
] as const;

export type IntakeField = (typeof INTAKE_FIELDS)[number];

/** Fields the row must carry or validation fails. */
export const REQUIRED_INTAKE_FIELDS: readonly IntakeField[] = [
  "email",
  "first_name",
  "last_name",
  "birthday",
  "phone",
  "gender",
  "region",
  "province",
  "municipality",
  "representation",
  "facebook_url",
];

/** Region 12 provinces → sample municipalities (mirrors the form's lists). */
export const MUNICIPALITIES_BY_PROVINCE: Record<string, string[]> = {
  "Davao del Sur": ["Davao City", "Sta. Cruz", "Bansalan"],
  "Davao Occidental": ["Malita", "Santa Maria", "Don Marcelino"],
  "Maguindanao del Norte": ["Cotabato City", "Barira", "Buldon"],
  "Maguindanao del Sur": ["Buluan", "Gen. Salipada K. Pendatun", "Mangudadatu"],
  "North Cotabato": ["Kidapawan City", "Kabacan", "Midsayap"],
  "South Cotabato": ["Koronadal City", "Tupi", "Polomolok"],
  Sarangani: ["General Santos City", "Alabel", "Malapatan"],
  "Sultan Kudarat": ["Isulan", "Tacurong City", "Esperanza"],
};

/** Human labels for the mapping selects and previews. */
export const FIELD_LABELS: Record<IntakeField, string> = {
  email: "Email",
  first_name: "First name",
  middle_name: "Middle name",
  last_name: "Last name",
  birthday: "Birthday",
  phone: "Phone number",
  gender: "Gender",
  region: "Region",
  province: "Province",
  municipality: "Municipality / City",
  representation: "Representation",
  facebook_url: "Facebook link",
  organization: "Organization",
  position: "Position",
  affiliations: "Affiliations",
  source_timestamp: "Timestamp",
};
