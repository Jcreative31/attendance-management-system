/**
 * Deterministic in-browser mock database (dev only).
 * Seeded with ~700 participants for the flagship program so pagination,
 * search and status math behave like production.
 * NEVER bundled into production: see src/lib/mock/index.ts gating.
 */
import type {
  AppSettings,
  AuditEvent,
  AttendanceRecord,
  Certificate,
  Program,
  Role,
  Session,
  User,
} from "@/types/domain";
import { MUNICIPALITIES_BY_PROVINCE, PROVINCES } from "@/modules/participants/constants";
import type {
  ColumnMapping,
  DuplicateStrategy,
  ImportRowStatus,
  IntakeRow,
  RowFieldError,
} from "@/modules/participants/types";
import type { IntakeField } from "@/modules/participants/constants";

/** mulberry32 — tiny deterministic PRNG so the seed is stable across reloads. */
export function prng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  "Maria", "Juan", "Ana", "Jose", "Angel", "Ramon", "Grace", "Mark", "Liza", "Carlo",
  "Nina", "Miguel", "Sofia", "Paolo", "Bea", "Jerome", "Karen", "Ryan", "Hazel", "Noel",
  "Diane", "Arnel", "Joy", "Kevin", "Mae", "Rodel", "Cathy", "Jomar", "Lara", "Ben",
];
const LAST = [
  "Santos", "Reyes", "Cruz", "Bautista", "Garcia", "Mendoza", "Torres", "Villanueva",
  "Ramos", "Aquino", "Dizon", "Flores", "Navarro", "Mercado", "Castillo", "Ocampo",
  "Panganiban", "Salazar", "Tolentino", "Valdez",
];
const ORGS = [
  "DepEd Region IV-A", "City College", "Young Leaders Network", "PWD Federation",
  "Rural Health Unit", "Youth Council", "State University", "NGO Alliance", null, null,
];
const GENDERS = ["Male", "Female"];
const REPRESENTATIONS = ["Student", "Young Professional", "Out-of-School Youth", "Educator", "Government Employee"];
const POSITIONS = ["Project Officer", "Coordinator", "Staff", "Supervisor"];

const SECRET = "mock-dev-secret";

function iso(d: Date): string {
  return d.toISOString();
}
function daysFrom(base: Date, days: number, hour = 9, minute = 0): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** A participant row as the mock "database" stores it (pre-masking). */
export interface MockParticipant {
  id: string;
  participant_code: string;
  full_name: string;
  email: string;
  phone: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  /** ISO date YYYY-MM-DD. */
  birthday: string;
  gender: string;
  region: string;
  province: string;
  municipality: string;
  representation: string;
  facebook_url: string;
  organization: string | null;
  position: string | null;
  affiliations: string | null;
  extra: Record<string, string> | null;
  source: "google_form" | "manual";
  source_timestamp: string | null;
  created_at: string;
}

/** A staged spreadsheet row inside an import batch (RA 10173: raw_row is purged on close). */
export interface MockImportRow {
  /** Spreadsheet row number (header = 1, first data row = 2). */
  row_number: number;
  status: ImportRowStatus;
  /** Raw mapped cell values — re-validated by the authoritative commit. */
  values: Record<IntakeField, string>;
  extra: Record<string, string>;
  /** Validated row, present unless status is "error". */
  row: IntakeRow | null;
  /** Per-field errors (error rows) or the duplicate reason. */
  errors: RowFieldError[];
  message: string | null;
  /** Verbatim row content — purged when the batch closes (retention setting). */
  raw_row: string | null;
  /** Original cells, kept so commit can re-validate authoritatively. Purged on close. */
  cells: string[];
  /** Participant this row matches by email at staging time, if any. */
  existing_participant_id: string | null;
  /** Set once the commit has written (or skipped) this row. */
  committed: boolean;
}

/** An uploaded, validated (uncommitted) import batch. */
export interface MockImportBatch {
  id: string;
  program_id: string;
  file_name: string;
  uploaded_by: string;
  status: "staged" | "committing" | "committed" | "cancelled";
  total_rows: number;
  committed_rows: number;
  headers: string[];
  mapping: ColumnMapping;
  duplicate_strategy: DuplicateStrategy;
  rows: MockImportRow[];
  /** Running totals across commit chunks. */
  created: number;
  updated: number;
  skipped: number;
  failed: number;
  created_at: string;
  committed_at: string | null;
}

export interface MockDb {
  settings: AppSettings;
  secret: string;
  roles: Role[];
  users: User[];
  programs: Program[];
  sessions: Session[];
  participants: MockParticipant[];
  import_batches: MockImportBatch[];
  enrollments: Array<{ program_id: string; participant_id: string }>;
  attendance: AttendanceRecord[];
  certificates: Certificate[];
  audit: AuditEvent[];
  /** Dev-only "who is scanning" — stands in for the real participant login. */
  identifiedParticipantId: string | null;
  csrfToken: string;
}

let idc = 0;
function uid(prefix: string): string {
  idc += 1;
  return `${prefix}_${idc.toString(36)}`;
}

const ALL_PERMS = [
  "dashboard:read", "programs:read", "programs:create", "programs:update", "programs:close",
  "sessions:read", "sessions:create", "sessions:update", "sessions:open",
  "participants:read", "participants:create", "participants:update", "participants:reveal", "participants:import",
  "attendance:read", "attendance:correct", "attendance:staff-scan",
  "certificates:read", "certificates:issue", "certificates:revoke",
  "reports:read", "reports:export", "audit:read",
  "users:read", "users:create", "users:update", "users:delete",
  "roles:read", "roles:update", "settings:read", "settings:update",
];

function buildSeed(): MockDb {
  const rand = prng(20261026);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const roles: Role[] = [
    { id: "role_admin", name: "admin", label: "Administrator", permissions: ["*"] },
    {
      id: "role_organizer", name: "organizer", label: "Organizer",
      permissions: [
        "dashboard:read", "programs:read", "programs:create", "programs:update",
        "sessions:read", "sessions:create", "sessions:update", "sessions:open",
        "participants:read", "participants:create", "participants:update", "participants:import",
        "attendance:read", "certificates:read", "certificates:issue", "reports:read", "reports:export",
      ],
    },
    {
      id: "role_scanner", name: "scanner", label: "Scanner / Staff",
      permissions: ["dashboard:read", "sessions:read", "participants:read", "attendance:read", "attendance:staff-scan"],
    },
    {
      id: "role_viewer", name: "viewer", label: "Viewer",
      permissions: [
        "dashboard:read", "programs:read", "sessions:read", "participants:read",
        "attendance:read", "certificates:read", "reports:read",
      ],
    },
  ];

  const users: User[] = [
    { id: "u_admin", name: "Admin", email: "admin@demo.local", role: "admin", permissions: ["*"] },
    { id: "u_organizer", name: "Olive Organizer", email: "organizer@demo.local", role: "organizer", permissions: roles[1].permissions },
    { id: "u_scanner", name: "Sam Scanner", email: "scanner@demo.local", role: "scanner", permissions: roles[2].permissions },
    { id: "u_viewer", name: "Vic Viewer", email: "viewer@demo.local", role: "viewer", permissions: roles[3].permissions },
  ];

  const programs: Program[] = [
    {
      id: "prog_lead", name: "Leadership Training 2026", description: "Regional youth leadership track",
      start_date: iso(daysFrom(today, -20)), end_date: iso(daysFrom(today, 20)),
      threshold_percent: 95, status: "open", session_count: 20, participant_count: 700,
      created_at: iso(daysFrom(today, -30)), updated_at: iso(daysFrom(today, -1)),
    },
    {
      id: "prog_orient", name: "New Employee Orientation", description: "Quarterly onboarding batch",
      start_date: iso(daysFrom(today, -60)), end_date: iso(daysFrom(today, -20)),
      threshold_percent: 90, status: "closed", session_count: 10, participant_count: 40,
      created_at: iso(daysFrom(today, -70)), updated_at: iso(daysFrom(today, -19)),
    },
  ];

  const sessions: Session[] = [];
  // Program A: 20 sessions. 12 closed, 1 open (today), 7 draft.
  for (let i = 1; i <= 20; i++) {
    const status: Session["status"] = i <= 12 ? "closed" : i === 13 ? "open" : "draft";
    const start = daysFrom(today, i - 13, 9); // session 13 is today
    sessions.push({
      id: `sess_lead_${i}`, program_id: "prog_lead", program_name: "Leadership Training 2026",
      title: `Session ${i}: ${["Foundations", "Vision", "Communication", "Team Building", "Planning", "Budgeting", "Public Speaking", "Conflict", "Ethics", "Service", "Campaign", "Impact", "Capstone", "Workshop", "Mentoring", "Review", "Simulation", "Fieldwork", "Defense", "Closing"][i - 1]}`,
      venue: i % 5 === 0 ? "Hall B" : "Main Hall",
      starts_at: iso(start), ends_at: iso(new Date(start.getTime() + 3 * 3600 * 1000)),
      late_after: iso(new Date(start.getTime() + 20 * 60 * 1000)),
      counts_toward_total: i !== 17, // one un-counted session to exercise the rules
      status, scanned_count: 0, enrolled_count: 700, created_by: "Admin", created_at: iso(daysFrom(today, -30)),
    });
  }
  // Program B: 10 sessions, all closed.
  for (let i = 1; i <= 10; i++) {
    const start = daysFrom(today, -60 + i * 3, 13);
    sessions.push({
      id: `sess_orient_${i}`, program_id: "prog_orient", program_name: "New Employee Orientation",
      title: `Orientation Day ${i}`, venue: "Main Hall",
      starts_at: iso(start), ends_at: iso(new Date(start.getTime() + 4 * 3600 * 1000)),
      late_after: iso(new Date(start.getTime() + 15 * 60 * 1000)),
      counts_toward_total: true, status: "closed", scanned_count: 0, enrolled_count: 40,
      created_at: iso(daysFrom(today, -70)), created_by: "Admin",
    });
  }

  // 700 participants for program A; 40 (reusing 20 from A + 20 new) for program B.
  const participants: MockDb["participants"] = [];
  function addParticipant(index: number, daysAgo: number) {
    const first = FIRST[Math.floor(rand() * FIRST.length)];
    const last = LAST[Math.floor(rand() * LAST.length)];
    const province = PROVINCES[Math.floor(rand() * PROVINCES.length)];
    const representation = REPRESENTATIONS[Math.floor(rand() * REPRESENTATIONS.length)];
    const gender = GENDERS[Math.floor(rand() * GENDERS.length)];
    let organization = ORGS[Math.floor(rand() * ORGS.length)];
    // The Young Professional branch requires an organization on the form.
    if (representation === "Young Professional" && !organization) organization = "Youth Council";
    const birthYear = today.getFullYear() - (15 + Math.floor(rand() * 21)); // 15–35 years old
    const birthMonth = 1 + Math.floor(rand() * 12);
    const birthDay = 1 + Math.floor(rand() * 28);
    const provinces = MUNICIPALITIES_BY_PROVINCE[province] ?? ["Koronadal City"];
    participants.push({
      id: uid("p"),
      participant_code: `P-${index.toString().padStart(4, "0")}`,
      full_name: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${index}@example.ph`,
      phone: `+63 9${Math.floor(rand() * 9)}${Math.floor(1000000 + rand() * 8999999)}`,
      first_name: first,
      middle_name: rand() < 0.3 ? FIRST[Math.floor(rand() * FIRST.length)] : null,
      last_name: last,
      birthday: `${birthYear}-${String(birthMonth).padStart(2, "0")}-${String(birthDay).padStart(2, "0")}`,
      gender,
      region: "Region 12 - SOCCSKSARGEN",
      province,
      municipality: provinces[Math.floor(rand() * provinces.length)],
      representation,
      facebook_url: `https://www.facebook.com/${first.toLowerCase()}.${last.toLowerCase()}.${index}`,
      organization: organization ?? null,
      position:
        representation === "Young Professional" ? POSITIONS[Math.floor(rand() * POSITIONS.length)] : null,
      affiliations: rand() < 0.25 ? "Example Youth Club" : null,
      extra: null,
      source: "google_form",
      source_timestamp: iso(daysFrom(today, -daysAgo)),
      created_at: iso(daysFrom(today, -daysAgo)),
    });
  }
  for (let i = 1; i <= 700; i++) addParticipant(i, 30);
  for (let i = 701; i <= 720; i++) addParticipant(i, 25);

  const enrollments: MockDb["enrollments"] = [];
  participants.slice(0, 700).forEach((p) => enrollments.push({ program_id: "prog_lead", participant_id: p.id }));
  [...participants.slice(0, 20), ...participants.slice(700)].forEach((p) =>
    enrollments.push({ program_id: "prog_orient", participant_id: p.id })
  );

  // Attendance: closed counted sessions. Base rate ~94% with per-participant drift
  // so all eligibility buckets appear.
  const attendance: AttendanceRecord[] = [];
  const closedLead = sessions.filter((s) => s.program_id === "prog_lead" && s.status === "closed");
  const closedOrient = sessions.filter((s) => s.program_id === "prog_orient");
  const drift = new Map<string, number>();
  participants.forEach((p) => drift.set(p.id, rand()));

  function seedAttendance(programSessions: Session[], pool: typeof participants, bias: number) {
    for (const s of programSessions) {
      for (const p of pool) {
        const d = drift.get(p.id) ?? rand();
        const present = rand() < Math.min(0.999, bias + (d - 0.5) * 0.12);
        if (!present) continue;
        const late = rand() < 0.04;
        const scannedAt = new Date(new Date(s.starts_at).getTime() + (late ? 25 : Math.floor(rand() * 18)) * 60 * 1000);
        attendance.push({
          id: uid("a"), session_id: s.id, session_title: s.title,
          program_id: s.program_id, participant_id: p.id,
          participant_code: p.participant_code, participant_name: p.full_name,
          scanned_at: iso(scannedAt), method: rand() < 0.05 ? "staff_scan" : "qr",
          late, correction_reason: null, recorded_by: null,
        });
      }
    }
  }
  seedAttendance(closedLead, participants.slice(0, 700), 0.94);
  seedAttendance(closedOrient, [...participants.slice(0, 20), ...participants.slice(700)], 0.95);

  // Certificates for the closed program: eligible participants already issued.
  const certificates: Certificate[] = [];
  const orientPool = [...participants.slice(0, 20), ...participants.slice(700)];
  orientPool.forEach((p, idx) => {
    const attended = attendance.filter((a) => a.participant_id === p.id && a.program_id === "prog_orient").length;
    if (attended * 100 >= 90 * 10) {
      certificates.push({
        id: uid("cert"), program_id: "prog_orient", program_name: "New Employee Orientation",
        participant_id: p.id, participant_code: p.participant_code, participant_name: p.full_name,
        verification_code: `MYC-${(idx + 1001).toString(36).toUpperCase()}-${Math.floor(rand() * 46656).toString(36).toUpperCase()}`,
        issued_at: iso(daysFrom(today, -18)), issued_by: "Admin", revoked_at: null, status: "issued",
      });
    }
  });

  const audit: AuditEvent[] = [
    { id: uid("ev"), actor: "Admin", action: "programs.create", resource: "program", resource_id: "prog_lead", at: iso(daysFrom(today, -30)), detail: null },
    { id: uid("ev"), actor: "Admin", action: "participants.import", resource: "program", resource_id: "prog_lead", at: iso(daysFrom(today, -29)), detail: "700 rows imported" },
    { id: uid("ev"), actor: "Admin", action: "programs.close", resource: "program", resource_id: "prog_orient", at: iso(daysFrom(today, -19)), detail: "Eligibility finalized" },
  ];

  return {
    settings: {
      default_threshold_percent: 95, qr_rotation_seconds: 30, qr_grace_seconds: 10,
      late_rule: "cut_off", certificate_template: "classic-navy",
    },
    secret: SECRET, roles, users, programs, sessions, participants, import_batches: [], enrollments,
    attendance, certificates, audit,
    identifiedParticipantId: null, csrfToken: "mock-csrf",
  };
}

export const db: MockDb = buildSeed();

export function nextId(prefix: string): string {
  return uid(prefix);
}

export function isEnrolled(programId: string, participantId: string): boolean {
  return db.enrollments.some((e) => e.program_id === programId && e.participant_id === participantId);
}

export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(user.length - 2, 1))}@${domain}`;
}
export function maskPhone(phone: string): string {
  const tail = phone.slice(-4);
  return `${"*".repeat(Math.max(phone.length - 4, 1))}${tail}`;
}
/** Keeps the year, hides month/day (identity-relevant part of a DOB). */
export function maskBirthday(birthday: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? `${birthday.slice(0, 4)}-**-**` : "****-**-**";
}
export function maskFacebookUrl(url: string): string {
  return url ? "https://www.facebook.com/••••••" : "";
}

export { ALL_PERMS };
