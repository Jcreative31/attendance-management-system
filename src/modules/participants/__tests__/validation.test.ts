import { describe, expect, it } from "vitest";
import {
  collapseWhitespace,
  normalizeEmail,
  normalizeFacebookUrl,
  normalizeGender,
  normalizeName,
  normalizePhone,
  normalizeProvince,
  parseBirthday,
  validateRow,
  validateRows,
  type MappedRowValues,
} from "../validation";
import { applyMapping, autoMapColumns, normalizeHeader } from "../mapping";
import { parseCsvTable } from "../utils";
import type { IntakeField } from "../constants";

/** A fully valid mapped row (the sample form response). */
function values(over: Partial<MappedRowValues> = {}): MappedRowValues {
  return {
    email: "juan.delacruz@example.com",
    first_name: "Juan",
    middle_name: "Santos",
    last_name: "Dela Cruz",
    birthday: "01/15/2000",
    phone: "09171234567",
    gender: "Male",
    region: "Region 12 - SOCCSKSARGEN",
    province: "South Cotabato",
    municipality: "Koronadal",
    representation: "Young Professional",
    facebook_url: "https://www.facebook.com/juan.example",
    organization: "Example Company Inc.",
    position: "Project Officer",
    affiliations: "",
    source_timestamp: "10/27/2026 9:30:00",
    ...over,
  };
}

describe("collapseWhitespace", () => {
  it("trims and collapses whitespace runs", () => {
    expect(collapseWhitespace("  Maria   Dela  Cruz ")).toBe("Maria Dela Cruz");
  });
});

describe("normalizeName", () => {
  it("title-cases ALL-CAPS names", () => {
    expect(normalizeName("DELA CRUZ")).toBe("Dela Cruz");
  });

  it("title-cases all-lowercase names", () => {
    expect(normalizeName("dela cruz")).toBe("Dela Cruz");
  });

  it("leaves mixed-case names untouched and preserves ñ", () => {
    expect(normalizeName("Maria Camiña")).toBe("Maria Camiña");
    expect(normalizeName("Camiña")).toBe("Camiña");
  });

  it("restarts capitalization after hyphens and apostrophes", () => {
    expect(normalizeName("SANTOS-DELA CRUZ")).toBe("Santos-Dela Cruz");
    expect(normalizeName("O'CONNER")).toBe("O'Conner");
  });
});

describe("normalizePhone", () => {
  it("accepts an already-normalized PH mobile", () => {
    expect(normalizePhone("09171234567")).toEqual({ ok: true, value: "09171234567" });
  });

  it("strips +63, spaces and dashes", () => {
    expect(normalizePhone("+639171234567")).toEqual({ ok: true, value: "09171234567" });
    expect(normalizePhone("+63 917-123-4567")).toEqual({ ok: true, value: "09171234567" });
    expect(normalizePhone(" 0917 123 4567 ")).toEqual({ ok: true, value: "09171234567" });
  });

  it("accepts a bare 63 country prefix", () => {
    expect(normalizePhone("639171234567")).toEqual({ ok: true, value: "09171234567" });
  });

  it("rejects everything else", () => {
    expect(normalizePhone("9171234567")).toEqual({ ok: false, reason: "format" });
    expect(normalizePhone("08171234567")).toEqual({ ok: false, reason: "format" });
    expect(normalizePhone("+1 917 123 4567")).toEqual({ ok: false, reason: "format" });
    expect(normalizePhone("091712345")).toEqual({ ok: false, reason: "format" });
    expect(normalizePhone("")).toEqual({ ok: false, reason: "empty" });
    expect(normalizePhone("   ")).toEqual({ ok: false, reason: "empty" });
  });
});

describe("parseBirthday", () => {
  const today = new Date(2026, 9, 27); // 27 Oct 2026

  it("parses the form's MM/DD/YYYY", () => {
    expect(parseBirthday("01/15/2000", today)).toEqual({ ok: true, iso: "2000-01-15" });
    expect(parseBirthday("1/5/2000", today)).toEqual({ ok: true, iso: "2000-01-05" });
  });

  it("accepts ISO dates from a Sheets date export", () => {
    expect(parseBirthday("2000-01-15", today)).toEqual({ ok: true, iso: "2000-01-15" });
  });

  it("drops a trailing time part", () => {
    expect(parseBirthday("1/15/2000 0:00:00", today)).toEqual({ ok: true, iso: "2000-01-15" });
    expect(parseBirthday("2000-01-15T00:00:00", today)).toEqual({ ok: true, iso: "2000-01-15" });
  });

  it("rejects DD/MM-ordered dates as ambiguous", () => {
    expect(parseBirthday("13/02/2000", today)).toEqual({ ok: false, reason: "ambiguous" });
  });

  it("rejects impossible calendar dates", () => {
    expect(parseBirthday("02/30/2000", today)).toEqual({ ok: false, reason: "invalid_date" });
    expect(parseBirthday("1999-02-29", today)).toEqual({ ok: false, reason: "invalid_date" });
  });

  it("accepts leap day when the year is a leap year", () => {
    expect(parseBirthday("2000-02-29", today)).toEqual({ ok: true, iso: "2000-02-29" });
  });

  it("rejects future dates and unparseable formats", () => {
    expect(parseBirthday("12/31/2999", today)).toEqual({ ok: false, reason: "future" });
    expect(parseBirthday("not a date", today)).toEqual({ ok: false, reason: "invalid_format" });
    expect(parseBirthday("", today)).toEqual({ ok: false, reason: "empty" });
  });

  it("rejects implausible ages", () => {
    expect(parseBirthday("01/01/1900", today)).toEqual({ ok: false, reason: "age" });
    expect(parseBirthday("01/01/2026", today)).toEqual({ ok: false, reason: "age" }); // under 5
  });
});

describe("normalizeGender / normalizeProvince", () => {
  it("normalizes gender case-insensitively and rejects others", () => {
    expect(normalizeGender("female")).toEqual({ ok: true, value: "Female" });
    expect(normalizeGender("MALE")).toEqual({ ok: true, value: "Male" });
    expect(normalizeGender("Other")).toEqual({ ok: false, reason: "value" });
  });

  it("matches the province list case-insensitively and rejects others", () => {
    expect(normalizeProvince("south cotabato")).toEqual({ ok: true, value: "South Cotabato" });
    expect(normalizeProvince("Manila")).toEqual({ ok: false, reason: "value" });
  });
});

describe("normalizeFacebookUrl", () => {
  it("accepts http(s) links on facebook.com and subdomains", () => {
    expect(normalizeFacebookUrl("https://www.facebook.com/juan.example").ok).toBe(true);
    expect(normalizeFacebookUrl("http://facebook.com/juan").ok).toBe(true);
    expect(normalizeFacebookUrl("https://m.facebook.com/juan").ok).toBe(true);
  });

  it("rejects lookalike hosts and non-http schemes without fetching", () => {
    expect(normalizeFacebookUrl("https://fb.com/juan").ok).toBe(false);
    expect(normalizeFacebookUrl("https://facebook.com.evil.com/juan").ok).toBe(false);
    expect(normalizeFacebookUrl("javascript:alert(1)").ok).toBe(false);
    expect(normalizeFacebookUrl("www.facebook.com/juan").ok).toBe(false); // no scheme
  });
});

describe("normalizeEmail", () => {
  it("lowercases and trims for identity comparisons", () => {
    expect(normalizeEmail(" Juan.DelaCruz@Example.COM ")).toEqual({ ok: true, value: "juan.delacruz@example.com" });
  });

  it("rejects malformed addresses", () => {
    expect(normalizeEmail("not-an-email").ok).toBe(false);
    expect(normalizeEmail("a@b").ok).toBe(false);
  });
});

describe("validateRow", () => {
  it("accepts a clean row and normalizes it", () => {
    const result = validateRow(values({ affiliations: "  Example Youth Club  " }), {});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.row.email).toBe("juan.delacruz@example.com");
    expect(result.row.birthday).toBe("2000-01-15");
    expect(result.row.phone).toBe("09171234567");
    expect(result.row.source).toBe("google_form");
    expect(result.row.source_timestamp).toBe("10/27/2026 9:30:00");
    expect(result.row.affiliations).toBe("Example Youth Club");
    expect(result.row.extra).toBeNull();
  });

  it("treats a missing middle name and blank affiliations as null", () => {
    const result = validateRow(values({ middle_name: "", affiliations: "" }), {});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.row.middle_name).toBeNull();
    expect(result.row.affiliations).toBeNull();
  });

  it("keeps unrecognized columns in extra", () => {
    const result = validateRow(values(), { "Favorite Color": "Blue" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.row.extra).toEqual({ "Favorite Color": "Blue" });
  });

  it("reports every broken field with its own message", () => {
    const result = validateRow(
      values({ email: "", phone: "12345", birthday: "13/02/2000", province: "Manila", gender: "X" }),
      {}
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const byField = Object.fromEntries(result.errors.map((e) => [e.field, e.message]));
    expect(byField.email).toBe("Email is required");
    expect(byField.phone).toMatch(/PH mobile/);
    expect(byField.birthday).toMatch(/Ambiguous/);
    expect(byField.province).toMatch(/allowed list/);
    expect(byField.gender).toMatch(/Male or Female/);
  });

  it("requires organization and position only for Young Professional", () => {
    const missing = validateRow(values({ organization: "", position: "", representation: "Young Professional" }), {});
    expect(missing.ok).toBe(false);
    if (missing.ok) return;
    expect(missing.errors.map((e) => e.field)).toEqual(expect.arrayContaining(["organization", "position"]));

    const student = validateRow(values({ organization: "", position: "", representation: "Student" }), {});
    expect(student.ok).toBe(true);
  });

  it("accepts unknown representation values (other form branches)", () => {
    expect(validateRow(values({ representation: "Athlete" }), {}).ok).toBe(true);
  });
});

describe("validateRows", () => {
  it("returns one result per row in order", () => {
    const results = validateRows([{ values: values(), extra: {} }, { values: values({ email: "bad" }), extra: {} }]);
    expect(results).toHaveLength(2);
    expect(results[0].ok).toBe(true);
    expect(results[1].ok).toBe(false);
  });
});

// ---------------------------------------------------------------- mapping

describe("autoMapColumns", () => {
  const headers = [
    "Timestamp",
    "Email Address",
    "First Name",
    "Middle Name",
    "Last Name",
    "Birthday",
    "Phone Number",
    "Gender",
    "Region",
    "Province",
    "Municipality / City",
    "Representation",
    "Facebook Profile Link",
    "Company / Organization",
    "Position / Designation",
    "Other Community Organizations / Affiliations",
  ];

  it("auto-matches the Google Form headers (case-insensitive, trimmed)", () => {
    const mapping = autoMapColumns(headers);
    expect(mapping[0]).toBe("source_timestamp");
    expect(mapping[1]).toBe("email");
    expect(mapping[2]).toBe("first_name");
    expect(mapping[4]).toBe("last_name");
    expect(mapping[10]).toBe("municipality");
    expect(mapping[12]).toBe("facebook_url");
    expect(mapping[13]).toBe("organization");
    expect(mapping[15]).toBe("affiliations");
  });

  it("leaves unknown headers unmapped (they become extra, never fatal)", () => {
    const mapping = autoMapColumns(["Email Address", "Favorite Color"]);
    expect(mapping[0]).toBe("email");
    expect(mapping[1]).toBeUndefined();
  });

  it("does not let a duplicate header steal an already-claimed field", () => {
    const mapping = autoMapColumns(["Email", "Email Address"]);
    expect(mapping[0]).toBe("email");
    expect(mapping[1]).toBeUndefined();
  });

  it("normalizes headers by lowercasing and trimming punctuation", () => {
    expect(normalizeHeader(" Email Address: ")).toBe("email address");
  });
});

describe("applyMapping", () => {
  const headers = ["Timestamp", "Email Address", "First Name", "Shirt Size"];
  const mapping: Record<number, IntakeField | "ignore"> = {
    0: "ignore",
    1: "email",
    2: "first_name",
  };

  it("fills mapped cells, drops ignored ones and routes the rest to extra", () => {
    const applied = applyMapping(["10/27/2026", "a@x.com", "Juan", "L"], headers, mapping);
    expect(applied.values.email).toBe("a@x.com");
    expect(applied.values.first_name).toBe("Juan");
    expect(applied.values.source_timestamp).toBe("");
    expect(applied.extra).toEqual({ "Shirt Size": "L" });
  });

  it("pre-fills every field so schema keys are always present", () => {
    const applied = applyMapping([], [], {});
    expect(Object.keys(applied.values)).toHaveLength(16);
  });

  it("lets the first column win when two target the same field", () => {
    const applied = applyMapping(["a@x.com", "b@x.com"], ["Email", "Email Address"], { 0: "email", 1: "email" });
    expect(applied.values.email).toBe("a@x.com");
  });
});

// ---------------------------------------------------------------- CSV parsing

describe("parseCsvTable", () => {
  it("parses headers and rows with a UTF-8 BOM and CRLF", () => {
    const table = parseCsvTable("\uFEFFEmail Address,First Name\r\na@x.com,Juan\r\n");
    expect(table.headers).toEqual(["Email Address", "First Name"]);
    expect(table.rows).toEqual([["a@x.com", "Juan"]]);
  });

  it("keeps quoted commas, doubled quotes and newlines inside cells", () => {
    const table = parseCsvTable('Email,Organization\na@x.com,"Example, Inc."\nb@x.com,"Line one\nLine two"\nc@x.com,"Say ""hi"""');
    expect(table.rows[0][1]).toBe("Example, Inc.");
    expect(table.rows[1][1]).toBe("Line one\nLine two");
    expect(table.rows[2][1]).toBe('Say "hi"');
  });

  it("returns empty structures for an empty file", () => {
    expect(parseCsvTable("")).toEqual({ headers: [], rows: [] });
    expect(parseCsvTable("Email,First Name")).toEqual({ headers: ["Email", "First Name"], rows: [] });
  });
});
