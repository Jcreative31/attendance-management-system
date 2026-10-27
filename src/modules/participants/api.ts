/**
 * Typed API client for the participants module.
 * List/detail contact fields arrive masked unless the viewer may reveal them;
 * the reveal call is a separate, audited endpoint (handled by useMaskedValue).
 */
import { downloadCsv, http, qs } from "@/lib/api";
import type { PageParams, Paginated } from "@/types/api";
import type {
  AttendanceRecord,
  Participant,
  ParticipantDetail,
  Program,
} from "@/types/domain";
import type {
  ColumnMapping,
  DuplicateStrategy,
  ImportBatch,
  ImportCommitResult,
  ImportRowPreview,
  ImportUploadResult,
  ParticipantInput,
} from "./types";

export function listParticipants(
  params: PageParams & {
    programId?: string;
    organization?: string;
    province?: string;
    municipality?: string;
    representation?: string;
  } = {}
): Promise<Paginated<Participant>> {
  return http.get(
    `/participants${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
      programId: params.programId,
      organization: params.organization,
      province: params.province,
      municipality: params.municipality,
      representation: params.representation,
    })}`
  );
}

export function getParticipant(id: string): Promise<ParticipantDetail> {
  return http.get<ParticipantDetail>(`/participants/${encodeURIComponent(id)}`);
}

export function createParticipant(input: ParticipantInput): Promise<Participant> {
  return http.post<Participant>("/participants", input);
}

export function updateParticipant(id: string, input: Partial<ParticipantInput>): Promise<Participant> {
  return http.put<Participant>(`/participants/${encodeURIComponent(id)}`, input);
}

// ---------------------------------------------------------------- import pipeline
// Contract: docs/import-api.md. The server parses, validates and commits;
// the client only maps columns and drives the chunked commit.

/**
 * Uploads the Application Form export (CSV/XLSX). The server parses it,
 * auto-matches the columns and validates every row; nothing is written
 * until commitImportBatch is called.
 */
export function importFile(programId: string, file: File, mapping?: ColumnMapping): Promise<ImportUploadResult> {
  const form = new FormData();
  form.append("file", file);
  if (mapping) form.append("mapping", JSON.stringify(mapping));
  return http.postForm<ImportUploadResult>(`/programs/${encodeURIComponent(programId)}/imports`, form);
}

/** Batch status + counts (for progress and resume-after-reload). */
export function getImportBatch(batchId: string): Promise<ImportBatch> {
  return http.get<ImportBatch>(`/imports/${encodeURIComponent(batchId)}`);
}

/** Staged rows, paginated; emails arrive masked unless revealable. */
export function listImportRows(
  batchId: string,
  params: PageParams & { status?: "all" | "valid" | "duplicate" | "error" } = {}
): Promise<Paginated<ImportRowPreview>> {
  return http.get(
    `/imports/${encodeURIComponent(batchId)}/rows${qs({
      status: params.status,
      page: params.page,
      page_size: params.page_size,
    })}`
  );
}

/**
 * Writes staged rows in server-side chunks. Call repeatedly while the
 * returned batch.status is "committing" (each call resumes the cursor);
 * useImportCommit drives that loop.
 */
export function commitImportBatch(
  batchId: string,
  body: { duplicate_strategy: DuplicateStrategy; mapping?: ColumnMapping }
): Promise<ImportCommitResult> {
  return http.post<ImportCommitResult>(`/imports/${encodeURIComponent(batchId)}/commit`, body);
}

/** Cancels an uncommitted batch (removes staged rows from the server). */
export function cancelImportBatch(batchId: string): Promise<{ ok: boolean }> {
  return http.del<{ ok: boolean }>(`/imports/${encodeURIComponent(batchId)}`);
}

/** Downloads the row/field/message error report (audited server-side). */
export function downloadImportErrors(batchId: string): Promise<void> {
  return downloadCsv(`/imports/${encodeURIComponent(batchId)}/errors.csv`);
}

/** Programs for the filter/import selects (page_size 100 keeps it to one page). */
export function listPrograms(params: PageParams = {}): Promise<Paginated<Program>> {
  return http.get<Paginated<Program>>(
    `/programs${qs({ page: params.page, page_size: params.page_size ?? 100 })}`
  );
}

/** Per-session attendance history — requires attendance:read (403 otherwise). */
export function listParticipantAttendance(
  participantId: string,
  params: PageParams = {}
): Promise<Paginated<AttendanceRecord>> {
  return http.get(
    `/attendance/participant/${encodeURIComponent(participantId)}${qs({
      page: params.page,
      page_size: params.page_size,
    })}`
  );
}
