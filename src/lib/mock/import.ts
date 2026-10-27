/**
 * Dev-only mock of the import API (docs/import-api.md).
 * The server is authoritative: upload parses + validates for preview, and
 * commit RE-validates every row from the stored cells before writing in
 * chunks of IMPORT_CHUNK_SIZE so each invocation stays short (Vercel rule).
 * Identity is the normalized email, which makes re-uploads idempotent.
 */
import {
  IMPORT_CHUNK_SIZE,
  MAX_UPLOAD_BYTES,
  RAW_ROW_RETENTION_DAYS,
} from "@/modules/participants/constants";
import { applyMapping, autoMapColumns } from "@/modules/participants/mapping";
import { readSpreadsheet } from "@/modules/participants/spreadsheet";
import { validateRow } from "@/modules/participants/validation";
import type {
  ColumnMapping,
  DuplicateStrategy,
  ImportBatch,
  ImportRowPreview,
  IntakeRow,
} from "@/modules/participants/types";
import { db, maskEmail, nextId } from "./db";
import type { MockImportBatch, MockImportRow, MockParticipant } from "./db";
import { audit, paginate, requirePerm } from "./util";
import type { MockRequest, MockResponse } from "./util";

function programName(programId: string): string {
  return db.programs.find((p) => p.id === programId)?.name ?? "";
}

function isEnrolledIn(programId: string, participantId: string): boolean {
  return db.enrollments.some((e) => e.program_id === programId && e.participant_id === participantId);
}

function nextParticipantCode(): string {
  let max = 0;
  for (const p of db.participants) {
    const n = Number(p.participant_code.replace(/\D/g, ""));
    if (n > max) max = n;
  }
  return `P-${String(max + 1).padStart(4, "0")}`;
}

function fullName(intake: Pick<IntakeRow, "first_name" | "middle_name" | "last_name">): string {
  return [intake.first_name, intake.middle_name, intake.last_name].filter(Boolean).join(" ");
}

function createFromIntake(intake: IntakeRow): MockParticipant {
  return {
    id: nextId("p"),
    participant_code: nextParticipantCode(),
    full_name: fullName(intake),
    email: intake.email,
    phone: intake.phone,
    first_name: intake.first_name,
    middle_name: intake.middle_name,
    last_name: intake.last_name,
    birthday: intake.birthday,
    gender: intake.gender,
    region: intake.region,
    province: intake.province,
    municipality: intake.municipality,
    representation: intake.representation,
    facebook_url: intake.facebook_url,
    organization: intake.organization,
    position: intake.position,
    affiliations: intake.affiliations,
    extra: intake.extra,
    source: "google_form",
    source_timestamp: intake.source_timestamp,
    created_at: new Date().toISOString(),
  };
}

function applyIntake(participant: MockParticipant, intake: IntakeRow): void {
  Object.assign(participant, {
    first_name: intake.first_name,
    middle_name: intake.middle_name,
    last_name: intake.last_name,
    birthday: intake.birthday,
    phone: intake.phone,
    gender: intake.gender,
    region: intake.region,
    province: intake.province,
    municipality: intake.municipality,
    representation: intake.representation,
    facebook_url: intake.facebook_url,
    organization: intake.organization,
    position: intake.position,
    affiliations: intake.affiliations,
    extra: intake.extra,
    source: "google_form" as const,
    source_timestamp: intake.source_timestamp,
  });
  participant.full_name = fullName(intake);
}

// ---------------------------------------------------------------- staging

/**
 * Parses the uploaded file, applies the mapping and validates every row.
 * Rows become "error" (validation), "duplicate" (same email later in the
 * file, or already enrolled in this program) or "valid".
 */
function stageRows(headers: string[], cellsRows: string[][], mapping: ColumnMapping, programId: string): MockImportRow[] {
  const firstSeenRow = new Map<string, number>();
  return cellsRows.map((cells, index) => {
    const rowNumber = index + 2; // header is spreadsheet row 1
    const { values, extra } = applyMapping(cells, headers, mapping);
    const result = validateRow(values, extra);

    const base: MockImportRow = {
      row_number: rowNumber,
      status: "error",
      values,
      extra,
      row: null,
      errors: [],
      message: null,
      raw_row: cells.join(" | "),
      cells,
      existing_participant_id: null,
      committed: false,
    };

    if (!result.ok) {
      return {
        ...base,
        errors: result.errors,
        message: result.errors.map((e) => `${e.field}: ${e.message}`).join("; "),
      };
    }

    const intake = result.row;
    const seenAt = firstSeenRow.get(intake.email);
    if (seenAt !== undefined) {
      return { ...base, status: "duplicate", row: intake, message: `Duplicate email in this file (first at row ${seenAt})` };
    }
    firstSeenRow.set(intake.email, rowNumber);

    const existing = db.participants.find((p) => p.email === intake.email) ?? null;
    if (existing && isEnrolledIn(programId, existing.id)) {
      return {
        ...base,
        status: "duplicate",
        row: intake,
        message: `Already enrolled in ${programName(programId)}`,
        existing_participant_id: existing.id,
      };
    }
    return { ...base, status: "valid", row: intake, existing_participant_id: existing?.id ?? null };
  });
}

function counts(batch: MockImportBatch) {
  let valid = 0;
  let duplicate = 0;
  let error = 0;
  for (const row of batch.rows) {
    if (row.status === "valid") valid++;
    else if (row.status === "duplicate") duplicate++;
    else error++;
  }
  return { valid, duplicate, error };
}

function presentBatch(batch: MockImportBatch): ImportBatch {
  const { valid, duplicate, error } = counts(batch);
  return {
    id: batch.id,
    program_id: batch.program_id,
    program_name: programName(batch.program_id),
    file_name: batch.file_name,
    uploaded_by: batch.uploaded_by,
    status: batch.status,
    total_rows: batch.total_rows,
    valid_rows: valid,
    duplicate_rows: duplicate,
    error_rows: error,
    committed_rows: batch.committed_rows,
    mapping: batch.mapping,
    duplicate_strategy: batch.duplicate_strategy,
    created_at: batch.created_at,
    committed_at: batch.committed_at,
  };
}

/** Rows arrive masked (like every other list) unless the viewer may reveal. */
function presentRow(row: MockImportRow, req: MockRequest): ImportRowPreview {
  const intake = row.row;
  const rawEmail = intake?.email ?? row.values.email ?? "";
  return {
    row_number: row.row_number,
    status: row.status,
    full_name: intake ? fullName(intake) : null,
    email: req.can("participants:reveal")
      ? rawEmail
      : rawEmail.includes("@")
        ? maskEmail(rawEmail)
        : rawEmail
          ? "•••"
          : "",
    province: intake?.province ?? null,
    municipality: intake?.municipality ?? null,
    representation: intake?.representation ?? null,
    organization: intake?.organization ?? null,
    message: row.message,
  };
}

// ---------------------------------------------------------------- commit

/** Writes up to IMPORT_CHUNK_SIZE unprocessed rows; returns when done. */
function commitChunk(batch: MockImportBatch, req: MockRequest): void {
  const chunk = batch.rows.filter((r) => !r.committed).slice(0, IMPORT_CHUNK_SIZE);
  for (const row of chunk) {
    row.committed = true;
    if (row.status === "error") {
      batch.failed++;
      continue;
    }
    if (row.status === "duplicate" && row.message?.startsWith("Duplicate email in this file")) {
      batch.skipped++; // first occurrence in the file wins, always
      continue;
    }
    const intake = row.row;
    if (!intake) {
      batch.failed++;
      continue;
    }
    const existing = db.participants.find((p) => p.email === intake.email);
    if (!existing) {
      const participant = createFromIntake(intake);
      db.participants.push(participant);
      db.enrollments.push({ program_id: batch.program_id, participant_id: participant.id });
      batch.created++;
      audit(req.actor, "participants.create", "participant", participant.id, participant.participant_code);
      continue;
    }
    const enrolled = isEnrolledIn(batch.program_id, existing.id);
    if (enrolled && batch.duplicate_strategy === "skip") {
      batch.skipped++;
      continue;
    }
    if (batch.duplicate_strategy === "update") applyIntake(existing, intake);
    if (!enrolled) db.enrollments.push({ program_id: batch.program_id, participant_id: existing.id });
    batch.updated++;
    audit(req.actor, "participants.update", "participant", existing.id, existing.participant_code);
  }
  batch.committed_rows += chunk.length;
}

function finishBatch(batch: MockImportBatch, req: MockRequest): void {
  batch.status = "committed";
  batch.committed_at = new Date().toISOString();
  if (RAW_ROW_RETENTION_DAYS <= 0) {
    // Data minimisation (RA 10173): drop verbatim content once closed.
    for (const row of batch.rows) {
      row.raw_row = null;
      row.cells = [];
    }
  }
  const program = db.programs.find((p) => p.id === batch.program_id);
  if (program) {
    program.participant_count = db.enrollments.filter((e) => e.program_id === batch.program_id).length;
  }
  audit(
    req.actor,
    "participants.import",
    "program",
    batch.program_id,
    `${batch.file_name}: ${batch.total_rows} rows — ${batch.created} created, ${batch.updated} updated, ${batch.skipped} skipped, ${batch.failed} errors`
  );
}

// ---------------------------------------------------------------- upload

async function handleUpload(req: MockRequest, programId: string): Promise<MockResponse> {
  const denied = requirePerm(req, "participants:import");
  if (denied) return denied;
  const program = db.programs.find((p) => p.id === programId);
  if (!program) return { status: 404, body: { code: "not_found", message: "Program not found" } };

  const file = req.body?.file as File | undefined;
  if (!file || typeof file !== "object" || !("name" in file)) {
    return { status: 400, body: { code: "file_required", message: "Choose a CSV or XLSX file to upload." } };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return { status: 413, body: { code: "file_too_large", message: "The file is larger than 10 MB." } };
  }

  let headers: string[];
  let cellsRows: string[][];
  try {
    const table = await readSpreadsheet(file);
    headers = table.headers;
    cellsRows = table.rows;
  } catch {
    return { status: 400, body: { code: "unreadable_file", message: "Could not read the file. Export it as CSV and retry." } };
  }
  if (headers.length === 0 || cellsRows.length === 0) {
    return { status: 400, body: { code: "empty_file", message: "The file has no data rows." } };
  }

  const requested = req.body?.mapping as ColumnMapping | undefined;
  const mapping: ColumnMapping = requested && Object.keys(requested).length > 0 ? requested : autoMapColumns(headers);
  const rows = stageRows(headers, cellsRows, mapping, programId);

  const batch: MockImportBatch = {
    id: nextId("imp"),
    program_id: programId,
    file_name: file.name,
    uploaded_by: req.actor,
    status: "staged",
    total_rows: rows.length,
    committed_rows: 0,
    headers,
    mapping,
    duplicate_strategy: "skip",
    rows,
    created: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    created_at: new Date().toISOString(),
    committed_at: null,
  };
  db.import_batches.push(batch);

  const { valid, duplicate, error } = counts(batch);
  audit(
    req.actor,
    "participants.import_staged",
    "program",
    programId,
    `${file.name}: ${rows.length} rows staged (${valid} valid, ${duplicate} duplicates, ${error} errors)`
  );
  return { status: 201, body: { batch: presentBatch(batch), headers } };
}

// ---------------------------------------------------------------- dispatch

/**
 * Handles /programs/:id/imports and /imports/:batchId* routes.
 * Returns null when the path belongs to another handler.
 */
export async function handleImport(
  req: MockRequest,
  seg: string[],
  method: string,
  param: (key: string) => string | undefined,
  pageParams: { page?: number; page_size?: number; search?: string }
): Promise<MockResponse | null> {
  // ---- POST /programs/:id/imports (multipart upload)
  if (seg[0] === "programs" && seg[2] === "imports" && method === "POST") {
    return handleUpload(req, seg[1] ?? "");
  }
  if (seg[0] !== "imports") return null;

  const batch = db.import_batches.find((b) => b.id === seg[1]);

  // ---- GET /imports/:batchId
  if (method === "GET" && seg.length === 2) {
    const denied = requirePerm(req, "participants:import");
    if (denied) return denied;
    if (!batch) return { status: 404, body: { code: "not_found", message: "Import batch not found" } };
    return { status: 200, body: presentBatch(batch) };
  }

  // ---- GET /imports/:batchId/rows?status=&page=
  if (method === "GET" && seg[2] === "rows") {
    const denied = requirePerm(req, "participants:import");
    if (denied) return denied;
    if (!batch) return { status: 404, body: { code: "not_found", message: "Import batch not found" } };
    const status = param("status");
    const filtered =
      !status || status === "all" ? batch.rows : batch.rows.filter((r) => r.status === status);
    return {
      status: 200,
      body: paginate(
        filtered.map((r) => presentRow(r, req)),
        pageParams
      ),
    };
  }

  // ---- GET /imports/:batchId/errors.csv (row, field, message — no raw values)
  if (method === "GET" && seg[2] === "errors.csv") {
    const denied = requirePerm(req, "participants:import");
    if (denied) return denied;
    if (!batch) return { status: 404, body: { code: "not_found", message: "Import batch not found" } };
    const lines: string[] = ["row,field,message"];
    for (const row of batch.rows) {
      for (const issue of row.errors) {
        lines.push(
          [row.row_number, issue.field, issue.message]
            .map((c) => `"${String(c).replace(/"/g, '""')}"`)
            .join(",")
        );
      }
    }
    // Exports are audited even without PII (README Step 7).
    audit(req.actor, "participants.import_errors", "import", batch.id, `${batch.file_name}: ${lines.length - 1} errors`);
    return { status: 200, body: { filename: `import-errors-${batch.id}.csv`, content: lines.join("\n") } };
  }

  // ---- POST /imports/:batchId/commit (body: duplicate_strategy?, mapping?)
  if (method === "POST" && seg[2] === "commit") {
    const denied = requirePerm(req, "participants:import");
    if (denied) return denied;
    if (!batch) return { status: 404, body: { code: "not_found", message: "Import batch not found" } };
    if (batch.status === "committed") {
      return { status: 409, body: { code: "already_committed", message: "This batch has already been committed." } };
    }
    if (batch.status === "cancelled") {
      return { status: 409, body: { code: "cancelled", message: "This batch was cancelled." } };
    }

    const strategy = req.body?.duplicate_strategy as DuplicateStrategy | undefined;
    if (strategy === "skip" || strategy === "update") batch.duplicate_strategy = strategy;

    // First invocation: re-validate authoritatively (mapping may have changed),
    // then write in chunks. Later invocations just resume the cursor.
    if (batch.committed_rows === 0) {
      const mapping = req.body?.mapping as ColumnMapping | undefined;
      if (mapping && Object.keys(mapping).length > 0) batch.mapping = mapping;
      if (batch.rows.some((r) => r.cells.length > 0)) {
        batch.rows = stageRows(batch.headers, batch.rows.map((r) => r.cells), batch.mapping, batch.program_id);
      }
      audit(req.actor, "participants.import_commit", "import", batch.id, `${batch.file_name}: ${batch.total_rows} rows, strategy=${batch.duplicate_strategy}`);
    }
    batch.status = "committing";
    commitChunk(batch, req);
    if (batch.committed_rows >= batch.total_rows) finishBatch(batch, req);

    return {
      status: 200,
      body: {
        batch: presentBatch(batch),
        created: batch.created,
        updated: batch.updated,
        skipped: batch.skipped,
        failed: batch.failed,
      },
    };
  }

  // ---- DELETE /imports/:batchId (cancel an uncommitted batch)
  if (method === "DELETE" && seg.length === 2) {
    const denied = requirePerm(req, "participants:import");
    if (denied) return denied;
    if (!batch) return { status: 404, body: { code: "not_found", message: "Import batch not found" } };
    if (batch.status === "committed") {
      return { status: 409, body: { code: "already_committed", message: "A committed batch cannot be deleted." } };
    }
    batch.status = "cancelled";
    db.import_batches = db.import_batches.filter((b) => b.id !== batch.id);
    audit(req.actor, "participants.import_cancel", "import", batch.id, batch.file_name);
    return { status: 200, body: { ok: true } };
  }

  return null;
}
