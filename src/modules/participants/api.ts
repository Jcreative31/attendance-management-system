/**
 * Typed API client for the participants module.
 * List/detail contact fields arrive masked unless the viewer may reveal them;
 * the reveal call is a separate, audited endpoint (handled by useMaskedValue).
 */
import { http, qs } from "@/lib/api";
import type { PageParams, Paginated } from "@/types/api";
import type {
  AttendanceRecord,
  JobStatus,
  Participant,
  ParticipantDetail,
  Program,
} from "@/types/domain";
import type { ImportJobAccepted, ImportRequest, ParticipantInput } from "./types";

export function listParticipants(
  params: PageParams & { programId?: string; organization?: string } = {}
): Promise<Paginated<Participant>> {
  return http.get(
    `/participants${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
      programId: params.programId,
      organization: params.organization,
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

/** Starts a CSV import job; poll getImportJob with the returned id. */
export function importParticipants(req: ImportRequest): Promise<ImportJobAccepted> {
  return http.post<ImportJobAccepted>("/participants/import", req);
}

export function getImportJob(jobId: string): Promise<JobStatus> {
  return http.get<JobStatus>(`/participants/job/${encodeURIComponent(jobId)}`);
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
