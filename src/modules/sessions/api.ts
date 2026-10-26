/** Typed API for the sessions module. All data (and tokens) come from the API. */
import { http, qs } from "@/lib/api";
import type { Paginated } from "@/types/api";
import type { AttendanceRecord, Program, Session } from "@/types/domain";
import type { CreateSessionInput, ScanCount, SessionStatusFilter, SessionTokenResponse, UpdateSessionInput } from "./types";

export interface ListSessionsParams {
  programId?: string;
  status?: SessionStatusFilter;
  page?: number;
  page_size?: number;
  search?: string;
}

/** GET /sessions — newest first, counts populated, server-side filtered/paginated. */
export function listSessions(params: ListSessionsParams): Promise<Paginated<Session>> {
  return http.get(
    `/sessions${qs({
      programId: params.programId,
      status: params.status && params.status !== "all" ? params.status : undefined,
      page: params.page,
      page_size: params.page_size,
      search: params.search,
    })}`
  );
}

/** GET /sessions/:id — with scanned/enrolled counts. */
export function getSession(id: string): Promise<Session> {
  return http.get(`/sessions/${encodeURIComponent(id)}`);
}

/** POST /sessions — creates a draft session (sessions:create, audited). */
export function createSession(input: CreateSessionInput): Promise<Session> {
  return http.post("/sessions", input);
}

/** PUT /sessions/:id — program cannot change; count changes are audited server-side. */
export function updateSession(id: string, input: UpdateSessionInput): Promise<Session> {
  return http.put(`/sessions/${encodeURIComponent(id)}`, input);
}

/** POST /sessions/:id/open — sessions:open, audited. */
export function openSession(id: string): Promise<Session> {
  return http.post(`/sessions/${encodeURIComponent(id)}/open`, {});
}

/** POST /sessions/:id/close — sessions:open, audited. */
export function closeSession(id: string): Promise<Session> {
  return http.post(`/sessions/${encodeURIComponent(id)}/close`, {});
}

/** DELETE /sessions/:id — sessions:create, audited. */
export function deleteSession(id: string): Promise<{ ok: boolean }> {
  return http.del(`/sessions/${encodeURIComponent(id)}`);
}

/**
 * GET /sessions/:id/token — sessions:open, audited.
 * Tokens are generated ONLY by the API; the frontend never creates/validates them.
 */
export function getSessionToken(id: string): Promise<SessionTokenResponse> {
  return http.get(`/sessions/${encodeURIComponent(id)}/token`);
}

/** GET /sessions/:id/scan-count — aggregate live counter for the projector (no personal data). */
export function getScanCount(id: string): Promise<ScanCount> {
  return http.get(`/sessions/${encodeURIComponent(id)}/scan-count`);
}

/** GET /programs — small helper for the program filter/select (first 100). */
export function listPrograms(): Promise<Paginated<Program>> {
  return http.get(`/programs${qs({ page: 1, page_size: 100 })}`);
}

/** GET /attendance?sessionId= — session roster, server-side paginated. */
export function listRoster(
  sessionId: string,
  params: { page: number; page_size: number; search?: string }
): Promise<Paginated<AttendanceRecord>> {
  return http.get(`/attendance${qs({ sessionId, page: params.page, page_size: params.page_size, search: params.search })}`);
}
