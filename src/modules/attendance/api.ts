/**
 * Typed attendance API. All lists are server-paginated (AGENTS.md rule:
 * the UI never fetches "everything" and filters client-side).
 */
import { ApiError, http, qs } from "@/lib/api";
import type { Paginated, ScanFailureReason, ScanResult } from "@/types/api";
import type { AttendanceRecord, Participant, Session } from "@/types/domain";
import type {
  DemoParticipant,
  ListAttendanceParams,
  ListParticipantsParams,
  ListSessionsParams,
} from "./types";

/**
 * Submits a scanned QR token.
 *
 * The API answers 201 with a success ScanResult, or 409 with a failure
 * ScanResult. The shared http client surfaces non-2xx as ApiError, whose
 * `code` field only carries `{code, message}` bodies — the scan failure uses
 * `{ok:false, reason, message}`, so `reason` is recovered from the message
 * text here (the message is what we actually show to the participant).
 */
export async function scanAttendance(token: string): Promise<ScanResult> {
  try {
    return await http.post<ScanResult>("/attendance/scan", { token });
  } catch (e) {
    if (e instanceof ApiError && e.status === 409) {
      return { ok: false, reason: classifyFailure(e.message), message: e.message };
    }
    throw e;
  }
}

/** Best-effort mapping of a 409 message back to the documented failure reasons. */
function classifyFailure(message: string): ScanFailureReason {
  const m = message.toLowerCase();
  if (m.includes("already")) return "already_recorded";
  if (m.includes("expired")) return "expired_token";
  if (m.includes("not open")) return "session_not_open";
  if (m.includes("enrolled")) return "not_enrolled";
  if (m.includes("cut-off") || m.includes("late")) return "late_not_allowed";
  return "invalid_token";
}

export function listAttendance(params: ListAttendanceParams): Promise<Paginated<AttendanceRecord>> {
  return http.get(
    `/attendance${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
      sessionId: params.sessionId,
      programId: params.programId,
      method: params.method,
    })}`
  );
}

/** Attendance history for one participant (server-paginated). */
export function listParticipantHistory(
  participantId: string,
  page: number,
  page_size: number
): Promise<Paginated<AttendanceRecord>> {
  return http.get(
    `/attendance/participant/${encodeURIComponent(participantId)}${qs({ page, page_size })}`
  );
}

/** Correction is audited server-side and requires a non-empty reason. */
export function correctAttendance(id: string, reason: string): Promise<AttendanceRecord> {
  return http.post<AttendanceRecord>(`/attendance/${encodeURIComponent(id)}/correct`, { reason });
}

/** Staff records attendance on a participant's behalf (no QR involved). */
export function staffScan(sessionId: string, participantId: string): Promise<AttendanceRecord> {
  return http.post<AttendanceRecord>("/attendance/staff-scan", {
    session_id: sessionId,
    participant_id: participantId,
  });
}

/** DEV ONLY: binds the public scan screen to a participant (stands in for login). */
export function identifyDemo(participantId: string): Promise<{ ok: true }> {
  return http.post<{ ok: true }>("/demo/identify", { participant_id: participantId });
}

/** DEV ONLY: the currently identified participant, or null. */
export function getDemoParticipant(): Promise<DemoParticipant | null> {
  return http.get<DemoParticipant | null>("/demo/participant");
}

/** Open sessions for pickers (staff scan, QR display, filters). */
export function listOpenSessions(): Promise<Paginated<Session>> {
  return http.get(`/sessions${qs({ status: "open", page: 1, page_size: 100 })}`);
}

/** Sessions for the filter picker (optionally narrowed to one program). */
export function listSessions(params: ListSessionsParams = {}): Promise<Paginated<Session>> {
  return http.get(
    `/sessions${qs({
      programId: params.programId,
      status: params.status,
      page: params.page ?? 1,
      page_size: params.pageSize ?? 100,
    })}`
  );
}

/**
 * Participant search for pickers. Contact fields are masked server-side —
 * never display them here.
 */
export function listParticipants(params: ListParticipantsParams = {}): Promise<Paginated<Participant>> {
  return http.get(
    `/participants${qs({
      search: params.search,
      page: params.page ?? 1,
      page_size: params.pageSize ?? 20,
    })}`
  );
}
