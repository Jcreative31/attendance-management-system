/**
 * Import pipeline tests against the dev mock server (the stand-in backend):
 * clean files, bad rows, both duplicate kinds, unknown columns, a 700-row
 * file, idempotent re-upload, BOM/XLSX/empty files, chunked commit,
 * authoritative re-validation, cancellation, audit privacy and 403s.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { handle } from "@/lib/mock/handlers";
import { db } from "@/lib/mock/db";
import type { Paginated } from "@/types/api";
import type { ImportBatch, ImportRowPreview, ImportUploadResult } from "../types";

type ImportCommitBody = {
  batch: ImportBatch;
  created: number;
  updated: number;
  skipped: number;
  failed: number;
};

const HEADERS = [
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

function makeCells(over: Partial<Record<string, string>> = {}): string[] {
  const row: Record<string, string> = {
    Timestamp: "10/27/2026 9:30:00",
    "Email Address": "juan.delacruz@example.com",
    "First Name": "Juan",
    "Middle Name": "Santos",
    "Last Name": "Dela Cruz",
    Birthday: "01/15/2000",
    "Phone Number": "09171234567",
    Gender: "Male",
    Region: "Region 12 - SOCCSKSARGEN",
    Province: "South Cotabato",
    "Municipality / City": "Koronadal",
    Representation: "Young Professional",
    "Facebook Profile Link": "https://www.facebook.com/juan.example",
    "Company / Organization": "Example Company Inc.",
    "Position / Designation": "Project Officer",
    "Other Community Organizations / Affiliations": "Example Youth Club",
    ...over,
  };
  return HEADERS.map((h) => row[h] ?? "");
}

function csv(rows: Array<Partial<Record<string, string>>>): string {
  return [HEADERS.join(","), ...rows.map((r) => makeCells(r).join(","))].join("\n");
}

function uploadFile(content: string, name = "myc-form.csv", body: Record<string, unknown> = {}) {
  return call("POST", "/programs/prog_lead/imports", {
    file: new File([content], name, { type: "text/csv" }),
    ...body,
  });
}

function call(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  can: (permission: string) => boolean = (p) => p.startsWith("participants")
) {
  return handle({ method, path, body, headers: {}, actor: "Tester", can });
}

/** Keeps calling commit until the batch leaves "committing" (chunked job). */
async function commitAll(batchId: string, body: Record<string, unknown> = {}): Promise<ImportCommitBody> {
  let last: ImportCommitBody | null = null;
  for (let guard = 0; guard < 50; guard++) {
    const res = await call("POST", `/imports/${batchId}/commit`, body);
    body = {}; // mapping/strategy apply to the first invocation only
    if (res.status !== 200) throw new Error(`commit failed: ${res.status} ${JSON.stringify(res.body)}`);
    last = res.body as ImportCommitBody;
    if (last.batch.status !== "committing") return last;
  }
  throw new Error("commit did not finish");
}

function participantCount(): number {
  return db.participants.length;
}

let saved: {
  participants: typeof db.participants;
  enrollments: typeof db.enrollments;
  audit: typeof db.audit;
  programs: Array<{ id: string; participant_count: number }>;
};

beforeEach(() => {
  saved = {
    participants: [...db.participants],
    enrollments: [...db.enrollments],
    audit: [...db.audit],
    programs: db.programs.map((p) => ({ id: p.id, participant_count: p.participant_count })),
  };
  db.import_batches.length = 0;
});

afterEach(() => {
  db.participants.length = 0;
  db.participants.push(...saved.participants);
  db.enrollments.length = 0;
  db.enrollments.push(...saved.enrollments);
  db.audit.length = 0;
  db.audit.push(...saved.audit);
  for (const snap of saved.programs) {
    const program = db.programs.find((p) => p.id === snap.id);
    if (program) program.participant_count = snap.participant_count;
  }
  db.import_batches.length = 0;
});

async function uploadBatch(rows: Array<Partial<Record<string, string>>>): Promise<ImportBatch> {
  const res = await uploadFile(csv(rows));
  expect(res.status).toBe(201);
  return (res.body as ImportUploadResult).batch;
}

describe("import: clean file", () => {
  it("stages, validates, commits and audits a clean file", async () => {
    const before = participantCount();
    const batch = await uploadBatch([
      { "Email Address": "juan.delacruz@example.com" },
      { "Email Address": "mara.reyes@example.com", "First Name": "Mara", "Middle Name": "", "Last Name": "Reyes" },
    ]);

    expect(batch.status).toBe("staged");
    expect(batch.total_rows).toBe(2);
    expect(batch.valid_rows).toBe(2);
    expect(batch.error_rows).toBe(0);
    expect(batch.duplicate_rows).toBe(0);

    const result = await commitAll(batch.id);
    expect(result.batch.status).toBe("committed");
    expect(result.created).toBe(2);
    expect(result.batch.committed_at).not.toBeNull();
    expect(participantCount()).toBe(before + 2);

    const created = db.participants.find((p) => p.email === "mara.reyes@example.com")!;
    expect(created.first_name).toBe("Mara");
    expect(created.middle_name).toBeNull(); // missing middle name is fine
    expect(created.province).toBe("South Cotabato");
    expect(created.source).toBe("google_form");
    expect(created.source_timestamp).toBe("10/27/2026 9:30:00");
    expect(db.enrollments.some((e) => e.program_id === "prog_lead" && e.participant_id === created.id)).toBe(true);

    const batchEvent = db.audit.find((e) => e.action === "participants.import");
    expect(batchEvent?.detail).toContain("myc-form.csv");
    expect(batchEvent?.detail).toContain("2 created");
  });
});

describe("import: invalid rows", () => {
  it("reports each bad field with its row number and keeps the good rows", async () => {
    const batch = await uploadBatch([
      { "Email Address": "ok1@example.com" },
      { "Email Address": "bad-phone@example.com", "Phone Number": "12345" },
      { "Email Address": "bad-date@example.com", Birthday: "13/02/2000" },
      { "Email Address": "bad-province@example.com", Province: "Manila" },
    ]);

    expect(batch.valid_rows).toBe(1);
    expect(batch.error_rows).toBe(3);

    const rows = (await call("GET", `/imports/${batch.id}/rows?status=error&page=1&page_size=20`))
      .body as Paginated<ImportRowPreview>;
    expect(rows.total).toBe(3);
    expect(rows.items[0].row_number).toBe(3); // spreadsheet row (header = 1)
    expect(rows.items[0].message).toMatch(/PH mobile/);
    expect(rows.items[1].message).toMatch(/Ambiguous/);
    expect(rows.items[2].message).toMatch(/allowed list/);
    // Row values never echo raw PII in messages.
    expect(rows.items.map((r) => r.message).join(" ")).not.toContain("12345");

    const csvRes = await call("GET", `/imports/${batch.id}/errors.csv`);
    const content = (csvRes.body as { content: string }).content;
    expect(content.split("\n")[0]).toBe("row,field,message");
    expect(content).toContain('"3","phone"');
    expect(content).toContain('"4","birthday"');
    expect(content).toContain('"5","province"');

    const result = await commitAll(batch.id);
    expect(result.created).toBe(1);
    expect(result.failed).toBe(3);
  });
});

describe("import: duplicates", () => {
  it("marks a repeated email inside the file and lets the first row win", async () => {
    const before = participantCount();
    const batch = await uploadBatch([
      { "Email Address": "twin@example.com", "First Name": "First" },
      { "Email Address": "twin@example.com", "First Name": "Second" },
    ]);
    expect(batch.valid_rows).toBe(1);
    expect(batch.duplicate_rows).toBe(1);

    const result = await commitAll(batch.id);
    expect(result.created).toBe(1);
    expect(result.skipped).toBe(1);
    expect(participantCount()).toBe(before + 1);
    expect(db.participants.find((p) => p.email === "twin@example.com")?.first_name).toBe("First");
  });

  it("detects an email already enrolled in the program; skip vs update strategy", async () => {
    const existing = db.participants[0];
    const before = participantCount();
    const batch = await uploadBatch([
      { "Email Address": existing.email, "First Name": "Renamed", "Municipality / City": "Tupi" },
    ]);
    expect(batch.duplicate_rows).toBe(1);

    const skipped = await commitAll(batch.id);
    expect(skipped.skipped).toBe(1);
    expect(participantCount()).toBe(before);
    expect(db.participants.find((p) => p.id === existing.id)?.first_name).toBe(existing.first_name);

    // Same file again, but with strategy=update — profile refreshed, no dup.
    const batch2 = await uploadBatch([
      { "Email Address": existing.email, "First Name": "Renamed", "Municipality / City": "Tupi" },
    ]);
    const updated = await commitAll(batch2.id, { duplicate_strategy: "update" });
    expect(updated.updated).toBe(1);
    expect(updated.created).toBe(0);
    expect(participantCount()).toBe(before);
    const refreshed = db.participants.find((p) => p.id === existing.id)!;
    expect(refreshed.first_name).toBe("Renamed");
    expect(refreshed.municipality).toBe("Tupi");
  });
});

describe("import: columns and files", () => {
  it("stores unrecognized columns in extra instead of failing", async () => {
    const res = await uploadFile(
      [HEADERS.concat("Shirt Size").join(","), makeCells().concat("Large").join(",")].join("\n")
    );
    const batch = (res.body as ImportUploadResult).batch;
    expect(batch.valid_rows).toBe(1);
    await commitAll(batch.id);
    const created = db.participants.find((p) => p.email === "juan.delacruz@example.com")!;
    expect(created.extra).toEqual({ "Shirt Size": "Large" });
  });

  it("handles a UTF-8 BOM and preserves ñ in names", async () => {
    const res = await uploadFile(
      "\uFEFF" + csv([{ "Email Address": "camina@example.com", "First Name": "Camiña", "Middle Name": "", "Last Name": "DELA CRUZ" }])
    );
    const upload = res.body as ImportUploadResult;
    expect(upload.batch.mapping[1]).toBe("email"); // BOM did not break header matching
    await commitAll(upload.batch.id);
    const created = db.participants.find((p) => p.email === "camina@example.com")!;
    expect(created.first_name).toBe("Camiña"); // mixed case + ñ untouched
    expect(created.last_name).toBe("Dela Cruz"); // ALL-CAPS gets Title Case
  });

  it("reads an XLSX upload", async () => {
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet([HEADERS, makeCells({ "Email Address": "xlsx@example.com" })]),
      "Responses"
    );
    const bytes = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const res = await call("POST", "/programs/prog_lead/imports", {
      file: new File([bytes], "form.xlsx", { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    });
    expect(res.status).toBe(201);
    const batch = (res.body as ImportUploadResult).batch;
    expect(batch.valid_rows).toBe(1);
    await commitAll(batch.id);
    expect(db.participants.some((p) => p.email === "xlsx@example.com")).toBe(true);
  });

  it("rejects empty and header-only files", async () => {
    expect((await uploadFile("")).status).toBe(400);
    expect((await uploadFile(HEADERS.join(","))).status).toBe(400);
  });

  it("rejects an unknown program", async () => {
    const res = await call("POST", "/programs/nope/imports", { file: new File(["a"], "a.csv") });
    expect(res.status).toBe(404);
  });
});

describe("import: scale and idempotency", () => {
  it("processes a 700-row file in chunks and stays idempotent on re-upload", async () => {
    const rows = Array.from({ length: 700 }, (_, i) => ({
      "Email Address": `bulk${i}@example.com`,
      "First Name": `Bulk${i}`,
      "Middle Name": "",
      "Last Name": "Row",
      Representation: "Student",
      "Company / Organization": "",
      "Position / Designation": "",
    }));
    const before = participantCount();
    const batch = await uploadBatch(rows);
    expect(batch.valid_rows).toBe(700);

    // First invocation writes exactly one chunk, then the loop finishes it.
    const first = (await call("POST", `/imports/${batch.id}/commit`, {})).body as ImportCommitBody;
    expect(first.batch.status).toBe("committing");
    expect(first.batch.committed_rows).toBe(100);
    const result = await commitAll(batch.id);
    expect(result.batch.status).toBe("committed");
    expect(result.created).toBe(700);
    expect(participantCount()).toBe(before + 700);

    // Re-upload of the same file: everything resolves as an enrolled duplicate.
    const again = await uploadBatch(rows);
    expect(again.duplicate_rows).toBe(700);
    expect(again.valid_rows).toBe(0);
    const second = await commitAll(again.id);
    expect(second.created).toBe(0);
    expect(second.skipped).toBe(700);
    expect(participantCount()).toBe(before + 700); // no duplicates created
  }, 30_000);
});

describe("import: lifecycle and permissions", () => {
  it("re-validates authoritatively at commit when the mapping changes", async () => {
    const batch = await uploadBatch([{ "Email Address": "strategy@example.com" }]);
    // Ignore the phone column at commit time → phone becomes missing → errors.
    const phoneColumn = HEADERS.indexOf("Phone Number");
    const res = await call("POST", `/imports/${batch.id}/commit`, {
      mapping: { ...batch.mapping, [phoneColumn]: "ignore" },
    });
    const body = res.body as ImportCommitBody;
    expect(body.batch.status).toBe("committed");
    expect(body.created).toBe(0);
    expect(body.failed).toBe(1);
    expect(db.participants.some((p) => p.email === "strategy@example.com")).toBe(false);
  });

  it("cancels an uncommitted batch and refuses to delete a committed one", async () => {
    const batch = await uploadBatch([{ "Email Address": "cancel@example.com" }]);
    expect((await call("DELETE", `/imports/${batch.id}`)).status).toBe(200);
    expect((await call("GET", `/imports/${batch.id}`)).status).toBe(404);
    expect((await call("POST", `/imports/${batch.id}/commit`, {})).status).toBe(404);

    const committed = await uploadBatch([{ "Email Address": "kept@example.com" }]);
    await commitAll(committed.id);
    expect((await call("DELETE", `/imports/${committed.id}`)).status).toBe(409);
    expect((await call("POST", `/imports/${committed.id}/commit`, {})).status).toBe(409);
  });

  it("keeps batch audit details free of emails and raw row content", async () => {
    const batch = await uploadBatch([{ "Email Address": "private@example.com" }]);
    await commitAll(batch.id);
    const details = db.audit.map((e) => `${e.action} ${e.detail ?? ""}`);
    expect(details.some((d) => d.includes("participants.import"))).toBe(true);
    expect(details.join(" ")).not.toContain("@");
    expect(details.join(" ")).not.toContain("private@example.com");
  });

  it("masks emails in row previews unless the viewer may reveal", async () => {
    const batch = await uploadBatch([{ "Email Address": "mask.me@example.com" }]);
    const masked = (
      (await call("GET", `/imports/${batch.id}/rows?page=1`, undefined, (p) => p === "participants:import"))
        .body as Paginated<ImportRowPreview>
    ).items[0];
    expect(masked.email).toBe("ma*****@example.com");

    const revealed = (
      (await call("GET", `/imports/${batch.id}/rows?page=1`, undefined, () => true)).body as Paginated<ImportRowPreview>
    ).items[0];
    expect(revealed.email).toBe("mask.me@example.com");
  });

  it("denies every import endpoint without participants:import", async () => {
    const deny = () => false;
    const batch = await uploadBatch([{ "Email Address": "perm@example.com" }]);
    const file = new File([csv([])], "x.csv");

    expect((await call("POST", "/programs/prog_lead/imports", { file }, deny)).status).toBe(403);
    expect((await call("GET", `/imports/${batch.id}`, undefined, deny)).status).toBe(403);
    expect((await call("GET", `/imports/${batch.id}/rows`, undefined, deny)).status).toBe(403);
    expect((await call("GET", `/imports/${batch.id}/errors.csv`, undefined, deny)).status).toBe(403);
    expect((await call("POST", `/imports/${batch.id}/commit`, {}, deny)).status).toBe(403);
    expect((await call("DELETE", `/imports/${batch.id}`, undefined, deny)).status).toBe(403);
  });
});
