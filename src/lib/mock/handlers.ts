/**
 * Mock API handlers (dev only). Implements the endpoint contract in README
 * Steps 7-9: server-side pagination/search, scan validation, eligibility,
 * program close, certificate issue/revoke, audit events.
 */
import type {
  AttendanceRecord,
  RoleName,
  User,
} from "@/types/domain";
import type { PageParams, Paginated, ScanResult } from "@/types/api";
import { db, isEnrolled, maskEmail, maskPhone, nextId } from "./db";
import { enrolledParticipants, summarize } from "./eligibility";
import { issueToken, verifyToken } from "./tokens";

export interface MockRequest {
  method: string;
  path: string; // e.g. /participants?programId=x&page=1
  body: Record<string, unknown> | undefined;
  headers: Record<string, string>;
  actor: string; // user name from the auth store; "public" for unauthenticated
  can: (permission: string) => boolean;
}

export interface MockResponse {
  status: number;
  body: unknown;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function audit(actor: string, action: string, resource: string, resourceId: string | null, detail: string | null = null) {
  db.audit.unshift({ id: nextId("ev"), actor, action, resource, resource_id: resourceId, at: new Date().toISOString(), detail });
}

function paginate<T>(rows: T[], params: PageParams): Paginated<T> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, params.page_size ?? 20));
  return { items: rows.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize), page, page_size: pageSize, total: rows.length };
}

function matchSearch(haystack: string, search?: string): boolean {
  if (!search) return true;
  return haystack.toLowerCase().includes(search.toLowerCase());
}

function requirePerm(req: MockRequest, permission: string): MockResponse | null {
  if (!req.can(permission)) return { status: 403, body: { code: "forbidden", message: `Missing permission: ${permission}` } };
  return null;
}

function body<T extends Record<string, unknown>>(): T {
  return {} as T;
}

function maskParticipant(p: { email: string; phone: string }, req: MockRequest) {
  if (req.can("participants:reveal")) return { email: p.email, phone: p.phone };
  return { email: maskEmail(p.email), phone: maskPhone(p.phone) };
}

function recalcProgramCounters(programId: string) {
  const program = db.programs.find((p) => p.id === programId);
  if (!program) return;
  program.session_count = db.sessions.filter((s) => s.program_id === programId).length;
  program.participant_count = db.enrollments.filter((e) => e.program_id === programId).length;
}

// ---------------------------------------------------------------- scan flow

function doScan(participantId: string, token: string): ScanResult {
  const claims = verifyToken(token);
  if (claims === "invalid_token") return { ok: false, reason: "invalid_token", message: "This QR code is not valid." };
  if (claims === "expired_token") return { ok: false, reason: "expired_token", message: "This QR code has expired. Please scan the current code on screen." };

  const session = db.sessions.find((s) => s.id === claims.session_id);
  if (!session) return { ok: false, reason: "invalid_token", message: "Session not found." };
  if (session.status !== "open") return { ok: false, reason: "session_not_open", message: "This session is not open for scanning." };
  if (!isEnrolled(session.program_id, participantId)) return { ok: false, reason: "not_enrolled", message: "You are not enrolled in this program." };
  if (db.attendance.some((a) => a.session_id === session.id && a.participant_id === participantId)) {
    return { ok: false, reason: "already_recorded", message: "You are already recorded for this session." };
  }

  const now = new Date();
  let late = false;
  if (session.late_after && now > new Date(session.late_after)) {
    if (db.settings.late_rule === "cut_off") {
      return { ok: false, reason: "late_not_allowed", message: "The late cut-off for this session has passed. Please see the organizer." };
    }
    late = true;
  }

  const participant = db.participants.find((p) => p.id === participantId)!;
  const record: AttendanceRecord = {
    id: nextId("a"), session_id: session.id, session_title: session.title,
    program_id: session.program_id, participant_id: participant.id,
    participant_code: participant.participant_code, participant_name: participant.full_name,
    scanned_at: now.toISOString(), method: "qr", late, correction_reason: null, recorded_by: null,
  };
  db.attendance.push(record);
  session.scanned_count = db.attendance.filter((a) => a.session_id === session.id).length;
  // Audit is server-side for every scan (README Step 10 row 6).
  audit(participant.full_name, "attendance.scan", "session", session.id, `${participant.participant_code} via qr`);
  return { ok: true, record_id: record.id, scanned_at: record.scanned_at, late };
}

// ---------------------------------------------------------------- handlers

export async function handle(req: MockRequest): Promise<MockResponse> {
  await sleep(60 + Math.random() * 120); // realistic latency
  const { method, path } = req;
  const [rawPath, queryString] = path.split("?");
  const q = new URLSearchParams(queryString ?? "");
  const param = (key: string) => q.get(key) ?? undefined;
  const pageParams: PageParams = { page: Number(param("page") ?? 1) || 1, page_size: Number(param("page_size") ?? 20) || 20, search: param("search") };
  const seg = rawPath.split("/").filter(Boolean);

  // ---- auth
  if (method === "POST" && rawPath === "/auth/login") {
    const email = String(req.body?.email ?? "").toLowerCase();
    const user = db.users.find((u) => u.email === email);
    if (!user) return { status: 401, body: { code: "invalid_credentials", message: "No account for that email." } };
    return { status: 200, body: { user, csrf: db.csrfToken } };
  }
  if (method === "POST" && rawPath === "/auth/logout") return { status: 200, body: { ok: true } };

  // ---- dev-only: identify the scanning participant (stands in for participant login)
  if (method === "POST" && rawPath === "/demo/identify") {
    db.identifiedParticipantId = String(req.body?.participant_id ?? "");
    return { status: 200, body: { ok: true } };
  }
  if (method === "GET" && rawPath === "/demo/participant") {
    const p = db.participants.find((x) => x.id === db.identifiedParticipantId);
    return { status: 200, body: p ? { id: p.id, full_name: p.full_name, participant_code: p.participant_code } : null };
  }

  if (method === "GET" && rawPath === "/auth/me") {
    return { status: 200, body: { name: req.actor } };
  }

  // ---- settings
  if (method === "GET" && rawPath === "/settings") {
    const denied = requirePerm(req, "settings:read");
    if (denied) return denied;
    return { status: 200, body: db.settings };
  }
  if (method === "PUT" && rawPath === "/settings") {
    const denied = requirePerm(req, "settings:update");
    if (denied) return denied;
    Object.assign(db.settings, req.body);
    audit(req.actor, "settings.update", "settings", null, JSON.stringify(req.body));
    return { status: 200, body: db.settings };
  }

  // ---- dashboard
  if (method === "GET" && rawPath === "/dashboard/summary") {
    const todayStr = new Date().toDateString();
    const openPrograms = db.programs.filter((p) => p.status === "open");
    const todaySessions = db.sessions.filter((s) => new Date(s.starts_at).toDateString() === todayStr);
    const scansToday = db.attendance.filter((a) => new Date(a.scanned_at).toDateString() === todayStr).length;
    let eligible = 0;
    let atRisk = 0;
    for (const program of openPrograms) {
      for (const p of enrolledParticipants(program.id)) {
        const s = summarize(program.id, p.id);
        if (s.status === "on_track") eligible++;
        if (s.status === "at_risk" || s.status === "cannot_recover") atRisk++;
      }
    }
    return {
      status: 200,
      body: {
        active_programs: openPrograms.length,
        today_sessions: todaySessions.length,
        scans_today: scansToday,
        eligible_participants: eligible,
        at_risk_participants: atRisk,
        open_sessions: db.sessions.filter((s) => s.status === "open").length,
      },
    };
  }

  // ---- programs
  if (seg[0] === "programs") {
    if (method === "GET" && seg.length === 1) {
      const denied = requirePerm(req, "programs:read");
      if (denied) return denied;
      const status = param("status");
      let rows = db.programs.filter((p) => matchSearch(p.name, pageParams.search));
      if (status && status !== "all") rows = rows.filter((p) => p.status === status);
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "GET" && seg.length === 2) {
      const program = db.programs.find((p) => p.id === seg[1]);
      if (!program) return { status: 404, body: { code: "not_found", message: "Program not found" } };
      let eligible = 0;
      let atRisk = 0;
      for (const p of enrolledParticipants(program.id)) {
        const s = summarize(program.id, p.id);
        if (s.status === "on_track" || s.status === "eligible") eligible++;
        if (s.status === "at_risk" || s.status === "cannot_recover") atRisk++;
      }
      return {
        status: 200,
        body: {
          ...program,
          counted_sessions: db.sessions.filter((s) => s.program_id === program.id && s.counts_toward_total).length,
          eligible_count: eligible,
          at_risk_count: atRisk,
        },
      };
    }
    if (method === "POST" && seg.length === 1) {
      const denied = requirePerm(req, "programs:create");
      if (denied) return denied;
      const now = new Date().toISOString();
      const program = {
        id: nextId("prog"),
        name: String(req.body?.name ?? "Untitled program"),
        description: (req.body?.description as string) ?? null,
        start_date: String(req.body?.start_date ?? now),
        end_date: String(req.body?.end_date ?? now),
        threshold_percent: Number(req.body?.threshold_percent ?? db.settings.default_threshold_percent),
        status: "open" as const, session_count: 0, participant_count: 0, created_at: now, updated_at: now,
      };
      db.programs.push(program);
      audit(req.actor, "programs.create", "program", program.id, program.name);
      return { status: 201, body: program };
    }
    if (method === "PUT" && seg.length === 2) {
      const denied = requirePerm(req, "programs:update");
      if (denied) return denied;
      const program = db.programs.find((p) => p.id === seg[1]);
      if (!program) return { status: 404, body: { code: "not_found", message: "Program not found" } };
      Object.assign(program, { name: req.body?.name ?? program.name, description: req.body?.description ?? program.description, start_date: req.body?.start_date ?? program.start_date, end_date: req.body?.end_date ?? program.end_date, threshold_percent: Number(req.body?.threshold_percent ?? program.threshold_percent), updated_at: new Date().toISOString() });
      audit(req.actor, "programs.update", "program", program.id, program.name);
      return { status: 200, body: program };
    }
    if (method === "DELETE" && seg.length === 2) {
      const denied = requirePerm(req, "programs:delete");
      if (denied) return denied;
      db.programs = db.programs.filter((p) => p.id !== seg[1]);
      audit(req.actor, "programs.delete", "program", seg[1] ?? null);
      return { status: 200, body: { ok: true } };
    }
    if (method === "POST" && seg[2] === "close") {
      const denied = requirePerm(req, "programs:close");
      if (denied) return denied;
      const program = db.programs.find((p) => p.id === seg[1]);
      if (!program) return { status: 404, body: { code: "not_found", message: "Program not found" } };
      program.status = "closed";
      program.updated_at = new Date().toISOString();
      audit(req.actor, "programs.close", "program", program.id, "Eligibility finalized");
      return { status: 200, body: program };
    }
  }

  // ---- sessions
  if (seg[0] === "sessions") {
    if (method === "GET" && seg.length === 1) {
      const denied = requirePerm(req, "sessions:read");
      if (denied) return denied;
      const programId = param("programId");
      const status = param("status");
      let rows = db.sessions
        .filter((s) => matchSearch(`${s.title} ${s.venue ?? ""} ${s.program_name}`, pageParams.search))
        .filter((s) => !programId || s.program_id === programId)
        .filter((s) => !status || status === "all" || s.status === status)
        .sort((a, b) => b.starts_at.localeCompare(a.starts_at));
      rows = rows.map((s) => ({
        ...s,
        scanned_count: db.attendance.filter((a) => a.session_id === s.id).length,
        enrolled_count: db.enrollments.filter((e) => e.program_id === s.program_id).length,
      }));
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "GET" && seg.length === 2) {
      const session = db.sessions.find((s) => s.id === seg[1]);
      if (!session) return { status: 404, body: { code: "not_found", message: "Session not found" } };
      return {
        status: 200,
        body: {
          ...session,
          scanned_count: db.attendance.filter((a) => a.session_id === session.id).length,
          enrolled_count: db.enrollments.filter((e) => e.program_id === session.program_id).length,
        },
      };
    }
    if (method === "POST" && seg.length === 1) {
      const denied = requirePerm(req, "sessions:create");
      if (denied) return denied;
      const program = db.programs.find((p) => p.id === req.body?.program_id);
      if (!program) return { status: 400, body: { code: "invalid", message: "Unknown program" } };
      const session = {
        id: nextId("sess"), program_id: program.id, program_name: program.name,
        title: String(req.body?.title ?? "Untitled session"),
        venue: (req.body?.venue as string) ?? null,
        starts_at: String(req.body?.starts_at ?? new Date().toISOString()),
        ends_at: String(req.body?.ends_at ?? new Date().toISOString()),
        late_after: (req.body?.late_after as string) ?? null,
        counts_toward_total: req.body?.counts_toward_total !== false,
        status: "draft" as const, scanned_count: 0,
        enrolled_count: db.enrollments.filter((e) => e.program_id === program.id).length,
        created_by: req.actor, created_at: new Date().toISOString(),
      };
      db.sessions.push(session);
      recalcProgramCounters(program.id);
      // Adding a counted session changes every percentage — audited (AGENTS.md).
      audit(req.actor, "sessions.create", "session", session.id, `${session.title} (${program.name})`);
      return { status: 201, body: session };
    }
    if (method === "PUT" && seg.length === 2) {
      const denied = requirePerm(req, "sessions:update");
      if (denied) return denied;
      const session = db.sessions.find((s) => s.id === seg[1]);
      if (!session) return { status: 404, body: { code: "not_found", message: "Session not found" } };
      const countedChanged = req.body?.counts_toward_total !== undefined && Boolean(req.body.counts_toward_total) !== session.counts_toward_total;
      Object.assign(session, {
        title: req.body?.title ?? session.title,
        venue: req.body?.venue ?? session.venue,
        starts_at: req.body?.starts_at ?? session.starts_at,
        ends_at: req.body?.ends_at ?? session.ends_at,
        late_after: req.body?.late_after ?? session.late_after,
        counts_toward_total: req.body?.counts_toward_total ?? session.counts_toward_total,
      });
      if (countedChanged) audit(req.actor, "sessions.update", "session", session.id, "counts_toward_total changed — percentages recalculated");
      return { status: 200, body: session };
    }
    if (method === "POST" && seg[2] === "open") {
      const denied = requirePerm(req, "sessions:open");
      if (denied) return denied;
      const session = db.sessions.find((s) => s.id === seg[1]);
      if (!session) return { status: 404, body: { code: "not_found", message: "Session not found" } };
      session.status = "open";
      audit(req.actor, "sessions.open", "session", session.id, session.title);
      return { status: 200, body: session };
    }
    if (method === "POST" && seg[2] === "close") {
      const denied = requirePerm(req, "sessions:open");
      if (denied) return denied;
      const session = db.sessions.find((s) => s.id === seg[1]);
      if (!session) return { status: 404, body: { code: "not_found", message: "Session not found" } };
      session.status = "closed";
      audit(req.actor, "sessions.close", "session", session.id, session.title);
      return { status: 200, body: session };
    }
    if (method === "DELETE" && seg.length === 2) {
      const denied = requirePerm(req, "sessions:create");
      if (denied) return denied;
      const session = db.sessions.find((s) => s.id === seg[1]);
      db.sessions = db.sessions.filter((s) => s.id !== seg[1]);
      if (session) {
        recalcProgramCounters(session.program_id);
        audit(req.actor, "sessions.delete", "session", session.id, session.title);
      }
      return { status: 200, body: { ok: true } };
    }
    if (method === "GET" && seg[2] === "token") {
      const denied = requirePerm(req, "sessions:open");
      if (denied) return denied;
      const session = db.sessions.find((s) => s.id === seg[1]);
      if (!session) return { status: 404, body: { code: "not_found", message: "Session not found" } };
      const { token, expiresAt } = issueToken(session.id);
      return { status: 200, body: { token, expires_at: expiresAt, rotation_seconds: db.settings.qr_rotation_seconds } };
    }
    if (method === "GET" && seg[2] === "scan-count") {
      const session = db.sessions.find((s) => s.id === seg[1]);
      if (!session) return { status: 404, body: { code: "not_found", message: "Session not found" } };
      return {
        status: 200,
        body: {
          scanned: db.attendance.filter((a) => a.session_id === session.id).length,
          total: db.enrollments.filter((e) => e.program_id === session.program_id).length,
        },
      };
    }
  }

  // ---- participants
  if (seg[0] === "participants") {
    if (method === "GET" && seg.length === 1) {
      const denied = requirePerm(req, "participants:read");
      if (denied) return denied;
      const programId = param("programId");
      const org = param("organization");
      const ids = programId ? new Set(db.enrollments.filter((e) => e.program_id === programId).map((e) => e.participant_id)) : null;
      let rows = db.participants
        .filter((p) => !ids || ids.has(p.id))
        .filter((p) => matchSearch(`${p.full_name} ${p.participant_code} ${p.email}`, pageParams.search))
        .filter((p) => !org || p.organization === org);
      const masked = rows.map((p) => ({
        id: p.id, participant_code: p.participant_code, full_name: p.full_name,
        ...maskParticipant(p, req), organization: p.organization,
        program_ids: db.enrollments.filter((e) => e.participant_id === p.id).map((e) => e.program_id),
        created_at: p.created_at,
      }));
      if (pageParams.search || programId || org) audit(req.actor, "participants.list", "participant", null, `search="${pageParams.search ?? ""}"`);
      return { status: 200, body: paginate(masked, pageParams) };
    }
    if (method === "GET" && seg[2] === "reveal") {
      const denied = requirePerm(req, "participants:reveal");
      if (denied) return denied;
      const p = db.participants.find((x) => x.id === seg[1]);
      if (!p) return { status: 404, body: { code: "not_found", message: "Participant not found" } };
      audit(req.actor, "participants.reveal", "participant", p.id, p.participant_code); // reveal is audited
      return { status: 200, body: { email: p.email, phone: p.phone } };
    }
    if (method === "GET" && seg.length === 2) {
      const denied = requirePerm(req, "participants:read");
      if (denied) return denied;
      const p = db.participants.find((x) => x.id === seg[1]);
      if (!p) return { status: 404, body: { code: "not_found", message: "Participant not found" } };
      const programIds = db.enrollments.filter((e) => e.participant_id === p.id).map((e) => e.program_id);
      return {
        status: 200,
        body: {
          id: p.id, participant_code: p.participant_code, full_name: p.full_name,
          ...maskParticipant(p, req), organization: p.organization, program_ids: programIds,
          created_at: p.created_at,
          attendance: programIds.map((pid) => {
            const program = db.programs.find((x) => x.id === pid)!;
            return { participant_id: p.id, program_id: pid, program_name: program.name, threshold_percent: program.threshold_percent, ...summarize(pid, p.id) };
          }),
        },
      };
    }
    if (method === "POST" && seg.length === 1) {
      const denied = requirePerm(req, "participants:create");
      if (denied) return denied;
      const p = {
        id: nextId("p"),
        participant_code: String(req.body?.participant_code ?? `P-${nextId("x")}`),
        full_name: String(req.body?.full_name ?? ""),
        email: String(req.body?.email ?? ""),
        phone: String(req.body?.phone ?? ""),
        organization: (req.body?.organization as string) ?? null,
        created_at: new Date().toISOString(),
      };
      db.participants.push(p);
      if (req.body?.program_id) {
        db.enrollments.push({ program_id: String(req.body.program_id), participant_id: p.id });
        recalcProgramCounters(String(req.body.program_id));
      }
      audit(req.actor, "participants.create", "participant", p.id, p.participant_code);
      return { status: 201, body: p };
    }
    if (method === "PUT" && seg.length === 2) {
      const denied = requirePerm(req, "participants:update");
      if (denied) return denied;
      const p = db.participants.find((x) => x.id === seg[1]);
      if (!p) return { status: 404, body: { code: "not_found", message: "Participant not found" } };
      Object.assign(p, {
        full_name: req.body?.full_name ?? p.full_name,
        email: req.body?.email ?? p.email,
        phone: req.body?.phone ?? p.phone,
        organization: req.body?.organization ?? p.organization,
      });
      audit(req.actor, "participants.update", "participant", p.id, p.participant_code);
      return { status: 200, body: p };
    }
    if (method === "POST" && seg[2] === "import") {
      const denied = requirePerm(req, "participants:import");
      if (denied) return denied;
      const rows = (req.body?.rows as Array<Record<string, string>>) ?? [];
      const programId = String(req.body?.program_id ?? "");
      const jobId = nextId("job");
      const errors: Array<{ row: number; message: string }> = [];
      let processed = 0;
      rows.forEach((row, i) => {
        if (!row.full_name || !row.email) {
          errors.push({ row: i + 1, message: "Missing full_name or email" });
          return;
        }
        const p = {
          id: nextId("p"), participant_code: row.participant_code || `P-${nextId("n")}`,
          full_name: row.full_name, email: row.email, phone: row.phone ?? "",
          organization: row.organization ?? null, created_at: new Date().toISOString(),
        };
        db.participants.push(p);
        if (programId) db.enrollments.push({ program_id: programId, participant_id: p.id });
        processed++;
      });
      if (programId) recalcProgramCounters(programId);
      db.jobs.set(jobId, { total: rows.length, processed, status: "completed", errors });
      audit(req.actor, "participants.import", "program", programId, `${processed} imported, ${errors.length} errors`);
      return { status: 202, body: { job_id: jobId } };
    }
    if (method === "GET" && seg[0] === "participants" && seg[2] === "job") {
      return { status: 200, body: db.jobs.get(seg[3]) ?? { status: "failed", total: 0, processed: 0, errors: [{ row: 0, message: "Unknown job" }] } };
    }
  }

  // ---- attendance
  if (seg[0] === "attendance") {
    if (method === "POST" && seg[1] === "scan") {
      const participantId = db.identifiedParticipantId;
      if (!participantId) return { status: 401, body: { code: "not_identified", message: "Identify a participant before scanning (dev mock)." } };
      const result = doScan(participantId, String(req.body?.token ?? ""));
      return { status: result.ok ? 201 : 409, body: result };
    }
    if (method === "POST" && seg[1] === "staff-scan") {
      const denied = requirePerm(req, "attendance:staff-scan");
      if (denied) return denied;
      const sessionId = String(req.body?.session_id ?? "");
      const participantId = String(req.body?.participant_id ?? "");
      const session = db.sessions.find((s) => s.id === sessionId);
      const p = db.participants.find((x) => x.id === participantId);
      if (!session || !p) return { status: 404, body: { code: "not_found", message: "Session or participant not found" } };
      if (db.attendance.some((a) => a.session_id === sessionId && a.participant_id === participantId)) {
        return { status: 409, body: { ok: false, reason: "already_recorded", message: "Already recorded" } };
      }
      const record: AttendanceRecord = {
        id: nextId("a"), session_id: session.id, session_title: session.title, program_id: session.program_id,
        participant_id: p.id, participant_code: p.participant_code, participant_name: p.full_name,
        scanned_at: new Date().toISOString(), method: "staff_scan", late: false,
        correction_reason: null, recorded_by: req.actor,
      };
      db.attendance.push(record);
      audit(req.actor, "attendance.staff_scan", "session", session.id, p.participant_code);
      return { status: 201, body: record };
    }
    if (method === "GET" && seg[1] === "participant" && seg.length === 3) {
      const denied = requirePerm(req, "attendance:read");
      if (denied) return denied;
      const rows = db.attendance.filter((a) => a.participant_id === seg[2]).sort((a, b) => b.scanned_at.localeCompare(a.scanned_at));
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "GET" && seg.length === 1) {
      const denied = requirePerm(req, "attendance:read");
      if (denied) return denied;
      const sessionId = param("sessionId");
      const programId = param("programId");
      const methodFilter = param("method");
      const rows = db.attendance
        .filter((a) => !sessionId || a.session_id === sessionId)
        .filter((a) => !programId || a.program_id === programId)
        .filter((a) => !methodFilter || methodFilter === "all" || a.method === methodFilter)
        .filter((a) => matchSearch(`${a.participant_name} ${a.participant_code}`, pageParams.search))
        .sort((a, b) => b.scanned_at.localeCompare(a.scanned_at));
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "POST" && seg[2] === "correct") {
      const denied = requirePerm(req, "attendance:correct");
      if (denied) return denied;
      const record = db.attendance.find((a) => a.id === seg[1]);
      if (!record) return { status: 404, body: { code: "not_found", message: "Record not found" } };
      const reason = String(req.body?.reason ?? "").trim();
      if (!reason) return { status: 400, body: { code: "reason_required", message: "A reason is required for corrections." } };
      record.method = "manual";
      record.correction_reason = reason;
      record.recorded_by = req.actor;
      audit(req.actor, "attendance.correct", "attendance", record.id, reason); // corrections are audited
      return { status: 200, body: record };
    }
  }

  // ---- certificates
  if (seg[0] === "certificates") {
    if (method === "GET" && seg.length === 1) {
      const denied = requirePerm(req, "certificates:read");
      if (denied) return denied;
      const programId = param("programId");
      const status = param("status");
      const rows = db.certificates
        .filter((c) => !programId || c.program_id === programId)
        .filter((c) => !status || status === "all" || c.status === status)
        .filter((c) => matchSearch(`${c.participant_name} ${c.participant_code} ${c.verification_code}`, pageParams.search));
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "POST" && seg[1] === "issue") {
      const denied = requirePerm(req, "certificates:issue");
      if (denied) return denied;
      const programId = String(req.body?.program_id ?? "");
      const program = db.programs.find((p) => p.id === programId);
      if (!program) return { status: 404, body: { code: "not_found", message: "Program not found" } };
      if (program.status !== "closed") {
        return { status: 400, body: { code: "program_open", message: "Certificates are issued after the program is closed." } };
      }
      let issued = 0;
      for (const p of enrolledParticipants(programId)) {
        const s = summarize(programId, p.id);
        if (s.status !== "eligible") continue;
        if (db.certificates.some((c) => c.program_id === programId && c.participant_id === p.id && c.status === "issued")) continue;
        db.certificates.push({
          id: nextId("cert"), program_id: programId, program_name: program.name,
          participant_id: p.id, participant_code: p.participant_code, participant_name: p.full_name,
          verification_code: `MYC-${p.participant_code.replace("P-", "")}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          issued_at: new Date().toISOString(), issued_by: req.actor, revoked_at: null, status: "issued",
        });
        issued++;
      }
      audit(req.actor, "certificates.issue", "program", programId, `${issued} issued`);
      return { status: 201, body: { issued } };
    }
    if (method === "POST" && seg[2] === "revoke") {
      const denied = requirePerm(req, "certificates:revoke");
      if (denied) return denied;
      const cert = db.certificates.find((c) => c.id === seg[1]);
      if (!cert) return { status: 404, body: { code: "not_found", message: "Certificate not found" } };
      const reason = String(req.body?.reason ?? "").trim();
      if (!reason) return { status: 400, body: { code: "reason_required", message: "A reason is required to revoke." } };
      cert.status = "revoked";
      cert.revoked_at = new Date().toISOString();
      audit(req.actor, "certificates.revoke", "certificate", cert.id, reason);
      return { status: 200, body: cert };
    }
  }
  if (seg[0] === "verify" && method === "GET") {
    const cert = db.certificates.find((c) => c.verification_code === seg[1] && c.status === "issued");
    if (!cert) return { status: 200, body: { valid: false } };
    // Public payload: name + program only, no contact data (README Step 9).
    return { status: 200, body: { valid: true, full_name: cert.participant_name, program_name: cert.program_name, issued_at: cert.issued_at } };
  }

  // ---- reports
  if (seg[0] === "reports") {
    if (method === "GET" && seg[1] === "by-program") {
      const denied = requirePerm(req, "reports:read");
      if (denied) return denied;
      const programId = param("programId") ?? db.programs[0]?.id;
      const program = db.programs.find((p) => p.id === programId);
      if (!program) return { status: 404, body: { code: "not_found", message: "Program not found" } };
      const rows = enrolledParticipants(program.id).map((p) => {
        const s = summarize(program.id, p.id);
        return { participant_code: p.participant_code, full_name: p.full_name, organization: p.organization, ...s };
      });
      const buckets = { on_track: 0, at_risk: 0, cannot_recover: 0, eligible: 0, below_threshold: 0, no_sessions: 0 } as Record<string, number>;
      rows.forEach((r) => (buckets[r.status] += 1));
      return { status: 200, body: { program: { id: program.id, name: program.name, threshold_percent: program.threshold_percent, status: program.status }, summary: buckets, rows: rows.slice(0, 500) } };
    }
    if (method === "GET" && seg[1] === "below-threshold") {
      const denied = requirePerm(req, "reports:read");
      if (denied) return denied;
      const programId = param("programId") ?? db.programs[0]?.id ?? "";
      const rows = enrolledParticipants(programId)
        .map((p) => ({ p, s: summarize(programId, p.id) }))
        .filter(({ s }) => s.status === "at_risk" || s.status === "cannot_recover" || s.status === "below_threshold")
        .map(({ p, s }) => ({ participant_code: p.participant_code, full_name: p.full_name, organization: p.organization, ...s }));
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "GET" && seg[1] === "export") {
      const denied = requirePerm(req, "reports:export");
      if (denied) return denied;
      const report = param("report") ?? "by-program";
      const programId = param("programId") ?? db.programs[0]?.id ?? "";
      const rows = enrolledParticipants(programId).map((p) => {
        const s = summarize(programId, p.id);
        return [p.participant_code, p.full_name, p.organization ?? "", s.attended, s.counted_sessions, s.percent ?? "", s.status];
      });
      // Exports contain PII → always audited (README Step 7).
      audit(req.actor, "reports.export", "program", programId, `${report}: ${rows.length} rows`);
      const csv = [["code", "name", "organization", "attended", "counted", "percent", "status"], ...rows]
        .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
        .join("\n");
      return { status: 200, body: { filename: `${report}-${programId}.csv`, content: csv } };
    }
  }

  // ---- users & roles
  if (seg[0] === "users") {
    if (method === "GET") {
      const denied = requirePerm(req, "users:read");
      if (denied) return denied;
      const rows = db.users.filter((u) => matchSearch(`${u.name} ${u.email}`, pageParams.search));
      return { status: 200, body: paginate(rows, pageParams) };
    }
    if (method === "POST") {
      const denied = requirePerm(req, "users:create");
      if (denied) return denied;
      const roleName = (req.body?.role as RoleName | undefined) ?? "viewer";
      const role = db.roles.find((r) => r.name === roleName);
      const user: User = {
        id: nextId("u"), name: String(req.body?.name ?? ""), email: String(req.body?.email ?? ""),
        role: roleName, permissions: role?.permissions ?? [],
      };
      db.users.push(user);
      audit(req.actor, "users.create", "user", user.id, user.email);
      return { status: 201, body: user };
    }
    if (method === "PUT") {
      const denied = requirePerm(req, "users:update");
      if (denied) return denied;
      const user = db.users.find((u) => u.id === seg[1]);
      if (!user) return { status: 404, body: { code: "not_found", message: "User not found" } };
      const role = db.roles.find((r) => r.name === req.body?.role);
      Object.assign(user, { name: req.body?.name ?? user.name, email: req.body?.email ?? user.email });
      if (req.body?.role) {
        user.role = req.body.role as RoleName;
        user.permissions = role?.permissions ?? [];
      }
      audit(req.actor, "users.update", "user", user.id, user.email);
      return { status: 200, body: user };
    }
    if (method === "DELETE") {
      const denied = requirePerm(req, "users:delete");
      if (denied) return denied;
      db.users = db.users.filter((u) => u.id !== seg[1]);
      audit(req.actor, "users.delete", "user", seg[1] ?? null);
      return { status: 200, body: { ok: true } };
    }
  }
  if (seg[0] === "roles" && method === "GET") {
    const denied = requirePerm(req, "roles:read");
    if (denied) return denied;
    return { status: 200, body: paginate(db.roles, pageParams) };
  }

  // ---- audit
  if (seg[0] === "audit-logs" && method === "POST") {
    // Client-initiated UI events; the API still writes the authoritative record.
    audit(req.actor, String(req.body?.action ?? "ui.action"), String(req.body?.resource ?? "ui"), (req.body?.resource_id as string) ?? null, (req.body?.detail as string) ?? null);
    return { status: 201, body: { ok: true } };
  }
  if (seg[0] === "audit-logs" && method === "GET") {
    const denied = requirePerm(req, "audit:read");
    if (denied) return denied;
    const actor = param("actor");
    const action = param("action");
    const rows = db.audit
      .filter((e) => !actor || e.actor.toLowerCase().includes(actor.toLowerCase()))
      .filter((e) => !action || e.action.startsWith(action))
      .filter((e) => matchSearch(`${e.action} ${e.resource} ${e.detail ?? ""}`, pageParams.search));
    return { status: 200, body: paginate(rows, pageParams) };
  }

  void body;
  return { status: 404, body: { code: "not_found", message: `No mock handler for ${method} ${rawPath}` } };
}
