# Attendance Management System — Build Guide

Stack: **React + TypeScript (Vite) · Tailwind CSS · shadcn/ui (compact)** · AI tooling: **OpenCode**

> Follow the steps in order. Each step ends with a **Done when** check.
> Commands and library names have not been run on your machine. Verify them against the current Vite, Tailwind, shadcn and OpenCode docs before relying on them.

---

## 0. Project Sheet

| Field | Value |
|---|---|
| Project name | Attendance Management System |
| Client / owner | {{CLIENT}} |
| Project type | Attendance / Events / Training |
| Modules | Dashboard · Programs · Sessions · Participants · Attendance · Certificates · Reports · Users · Roles · Audit Logs · Settings |
| Roles | Admin, Organizer, Scanner/Staff (optional), Viewer, Participant |
| Sensitive data | PII (participant information) |
| Backend / API base URL | {{API_URL}} |
| Core rules | QR scan every session · 95% attendance to earn a certificate |
| Scale | About **700 participants** per program |
| Venue | Usually **one hall**; sometimes several |
| Hosting | Vercel |
| Sessions | Added by an **administrator** per program; the count is not fixed up front |

---

## 1. What the system does

1. An organizer creates a **program** and imports its **participants** (about 700). An administrator adds **sessions** to the program as needed.
2. When a session opens, the system shows a **session QR code** (rotating, short-lived).
3. Each participant **scans the QR** with their phone and is recorded as present for that session. One record per participant per session.
4. The system computes each participant's attendance:

   `attendance % = sessions attended ÷ total counted sessions × 100`

5. Participants at or above the threshold (**95% by default**) become **eligible**. An authorized user issues the **certificate** (PDF with a verification code).

### Decisions to confirm with the client

These affect the design, so settle them before building:

| Question | Why it matters |
|---|---|
| ~~Session QR or personal QR?~~ | **Decided:** the client wants the session QR projected on screen, scanned by each participant. Staff scanning a participant's QR is a proposed fallback (`staff_scan`), to be confirmed. |
| How is a participant identified when scanning? (login, participant code, or personal link) | The scan must be tied to a known participant. |
| Are excused absences counted or removed from the total? | Changes the percentage. With 95%, a program of 10 sessions allows **zero** missed sessions (9/10 = 90%). With 20 sessions it allows one (19/20 = 95%). |
| What if a session is cancelled or a participant joins late? | Decides whether it counts in the denominator. |
| Sessions are added mid-program: do percentages change for everyone? | Yes. Each added counted session changes every percentage, so the system shows **provisional** status until the program closes. Confirm this with the client. |
| Several halls: one session or separate sessions per hall? | This guide assumes one session, with the same QR on every projector, and an optional hall label. |
| Late arrivals: counted as present? | Need a cut-off time per session. |
| Is the 95% fixed or per program? | This guide makes it a per-program setting with 95 as the default. |

---

## 2. Prerequisites

- Node 20+ and `pnpm` (or npm)
- Git
- OpenCode installed (see Step 12)

**Done when:** `node -v`, `pnpm -v`, `git --version` all print versions.

---

## 3. Scaffold, Tailwind, shadcn

```bash
pnpm create vite@latest attendance-system --template react-ts
cd attendance-system
pnpm install
pnpm add tailwindcss @tailwindcss/vite react-router-dom
pnpm dlx shadcn@latest init
pnpm dlx shadcn@latest add button input label select checkbox dialog sheet \
  dropdown-menu table tabs badge card avatar tooltip sonner form \
  scroll-area separator skeleton popover calendar command progress
```

`vite.config.ts`

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
```

`src/index.css` (top): `@import "tailwindcss";`

`tsconfig.json` and `tsconfig.app.json`, inside `compilerOptions`:

```json
"baseUrl": ".",
"paths": { "@/*": ["./src/*"] }
```

**Done when:** `pnpm dev` runs, a Tailwind class renders, `@/` imports resolve, and `src/components/ui/button.tsx` exists.

---

## 4. Compact design system

Dense admin UI. Navy primary, slate background, amber and green accents.

```css
:root {
  --background: #f1f5f9;
  --foreground: #0f172a;
  --card: #ffffff;
  --primary: #0b2a5b;
  --primary-foreground: #ffffff;
  --accent-amber: #f59e0b;
  --accent-green: #16a34a;
  --border: #e2e8f0;
  --radius: 0.5rem;
}
html { font-size: 14px; }
body { @apply bg-[var(--background)] text-[var(--foreground)] text-sm; }
```

| Element | Compact setting |
|---|---|
| Buttons, inputs, selects | `h-8 text-sm px-3` |
| Table rows | `h-9`, cell `py-1.5 px-3 text-sm` |
| Card padding | `p-3` |
| Page gap | `gap-3` / `space-y-3` |
| Headings | `text-base font-semibold` (page title `text-lg`) |
| Icon size | `size-4` |

Edit the files in `components/ui/` directly so compact sizing is the default.

**Done when:** a form with 5 fields and a 10-row table fit on one laptop screen without scrolling.

### 4a. QR libraries (needs your approval first, per AGENTS.md)

| Need | Candidate (verify current maintenance before adding) |
|---|---|
| Display the session QR | `qrcode.react` |
| Scan with the phone camera | `@yudiel/react-qr-scanner` |

Camera access in browsers requires **HTTPS** (localhost is the exception). Plan HTTPS for any environment where participants scan.

---

## 5. Folder structure

```
src/
├── app/                 # providers, router, layout shell
├── components/
│   ├── ui/              # shadcn (compact-edited)
│   ├── layout/          # Sidebar, Topbar, Banner
│   └── shared/          # DataTable, KpiCard, ConfirmDialog, PageHeader
├── config/modules.ts    # module registry
├── hooks/               # global hooks
├── lib/                 # api client, utils
├── modules/<name>/{pages,components,hooks,api.ts,types.ts,index.ts}
├── store/
└── types/
```

```bash
for m in dashboard programs sessions participants attendance certificates reports users roles audit-logs settings; do
  mkdir -p src/modules/$m/{pages,components,hooks}
  touch src/modules/$m/{api.ts,types.ts,index.ts}
done
```

**Done when:** every module in the Project Sheet has a folder.

---

## 6. Module registry

`src/config/modules.ts`

```ts
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, CalendarDays, ListChecks, Users, ScanLine,
  Award, BarChart3, Shield, ScrollText, Settings,
} from "lucide-react";

export type ModuleGroup = "Operations" | "Participants" | "Governance" | "Administration";

export interface AppModule {
  key: string; label: string; path: string;
  icon: LucideIcon; group: ModuleGroup; permission: string;
}

export const modules: AppModule[] = [
  { key: "dashboard", label: "Dashboard", path: "/", icon: LayoutDashboard, group: "Operations", permission: "dashboard:read" },
  { key: "programs", label: "Programs", path: "/programs", icon: CalendarDays, group: "Operations", permission: "programs:read" },
  { key: "sessions", label: "Sessions", path: "/sessions", icon: ListChecks, group: "Operations", permission: "sessions:read" },
  { key: "attendance", label: "Attendance", path: "/attendance", icon: ScanLine, group: "Operations", permission: "attendance:read" },
  { key: "participants", label: "Participants", path: "/participants", icon: Users, group: "Participants", permission: "participants:read" },
  { key: "certificates", label: "Certificates", path: "/certificates", icon: Award, group: "Participants", permission: "certificates:read" },
  { key: "reports", label: "Reports", path: "/reports", icon: BarChart3, group: "Governance", permission: "reports:read" },
  { key: "audit", label: "Audit Logs", path: "/audit-logs", icon: ScrollText, group: "Governance", permission: "audit:read" },
  { key: "users", label: "Users", path: "/users", icon: Users, group: "Administration", permission: "users:read" },
  { key: "roles", label: "Roles", path: "/roles", icon: Shield, group: "Administration", permission: "roles:read" },
  { key: "settings", label: "Settings", path: "/settings", icon: Settings, group: "Administration", permission: "settings:read" },
];
```

Adding a module = add a folder + one registry entry. Sidebar and router filter by the user's permissions.

**Done when:** a user without `users:read` does not see "Users" and is redirected from `/users`.

---

## 7. Module specs

Permissions follow `module:read|create|update|delete|export`, plus the extras noted.

| Module | Purpose | Key screens | Extra permissions | Sensitive fields |
|---|---|---|---|---|
| Dashboard | Overview | KPIs: active programs, today's sessions, scans today, eligible participants, at-risk participants | — | — |
| Programs | A set of sessions with an attendance threshold | List, form (name, dates, **threshold %**, default 95), **Close program** (makes eligibility final) | `programs:close` | — |
| Sessions | Individual meetings of a program, **added by an administrator at any time** | List, form (date, start/end, hall label, late cut-off, counted yes/no), **Open/Close session** | `sessions:create`, `sessions:open` | — |
| Participants | Participant information and enrollment (about 700 per program) | Paginated list, detail, form, **CSV import as background job** with error report, send personal link/code | `participants:reveal`, `participants:import` | Contact number, email, ID numbers, address |
| Attendance | Scanning and records | **Projector view** (full-screen rotating QR), **Scan screen** (mobile), live scan counter, paginated roster, per-participant history, **staff-scan fallback** screen | `attendance:correct` (reason required), `attendance:staff-scan` | — |
| Certificates | Eligibility and issuing | Eligible list, issue, bulk issue, revoke, public verify page | `certificates:issue`, `certificates:revoke` | Participant name on certificate |
| Reports | Summaries | Attendance by program, by participant, below-threshold list, export | `reports:export` | Exports contain PII, so audit them |
| Users / Roles | Staff accounts and RBAC | Standard | — | — |
| Audit Logs | Who did what | Filterable log | — | — |
| Settings | Defaults | Default threshold, QR rotation interval, late rule, certificate template | — | — |

### Suggested data model (backend)

| Entity | Main fields |
|---|---|
| Program | id, name, start/end date, threshold_percent (default 95), status |
| Session | id, program_id, title, venue (optional hall label), starts_at, ends_at, late_after, counts_toward_total, status, created_by |
| Participant | id, participant_code, full_name, email, phone, organization (collect only what you need) |
| Enrollment | program_id, participant_id |
| AttendanceRecord | id, session_id, participant_id, scanned_at, method (`qr`, `staff_scan` or `manual`), correction_reason, recorded_by. **Unique (session_id, participant_id)**; index on participant_id |
| Certificate | id, program_id, participant_id, verification_code (unique), issued_at, issued_by, revoked_at |
| AuditEvent | id, actor, action, resource, resource_id, at |

---

## 8. QR scan flow

```
Organizer opens session ──► API creates signed, short-lived token (session-bound)
        │
        ▼
Projector view shows QR (new token every 30–60 s; previous token accepted for a short grace period)
        │
Participant scans ──► phone opens /scan?t=<token> ──► participant is identified
        │
        ▼
POST /attendance/scan { token }
API checks: token signature + not expired · session is open · participant enrolled ·
            not already recorded · within late rule
        │
        ▼
Record saved + audit event ──► phone shows "Recorded" / reason for failure
```

Anti-cheating notes:
- Rotating tokens stop a photographed QR from being shared hours later. A participant forwarding a live screenshot in real time is still possible; the identification step and optional on-site check reduce it.
- Do not accept a scan for a participant who is not logged in or identified.
- Rate-limit the scan endpoint on the server.
- Never embed participant data inside the QR payload.

---

## 8a. Scale: about 700 participants

| Area | Approach |
|---|---|
| Scan spike | Hundreds of scans arrive within a minute or two. Keep the scan request light: validate token, insert one row, return. No percentage math inside it. |
| Duplicates | `UNIQUE (session_id, participant_id)` in the database. A concurrent second scan returns "already recorded". |
| Token timing | Rotate every 30–60 s. Accept the previous token for a few seconds so people scanning at a refresh are not rejected. |
| Rate limiting | Per authenticated participant, never per IP. The whole room shares the venue's public IP. |
| One hall | One projector shows the QR. Use a large, high-contrast code, the session name and a countdown. A second screen helps in big halls. |
| Several halls | Same session, same token, shown on every projector. Optional hall label on the session for reporting. |
| Connectivity | Test the venue network before session 1. Tell participants they can use mobile data. Staff-scan fallback and a manual-with-reason path cover failures. |
| Lists | Server-side pagination, search and filters in `DataTable`. Never load all 700+ rows to filter in the browser. |
| Import | CSV import runs as a background job, reports row errors, and sends each participant a personal link or code. |
| Calculations | Percentages and eligibility are aggregate queries on the server (cached or materialized) and recomputed when sessions or records change. |
| Live counter | The projector or organizer screen can show "scanned so far" per session, fed by a count endpoint, not by loading the roster. |
| Staff-scan fallback | For forgotten phones or failed scans. Recorded as `staff_scan` (or `manual` with a reason) and audited. Staff use a limited role. |
| Bulk certificates | Background job with progress. Issue after the program closes. |

Load-test the scan endpoint with at least 700 simulated participants before go-live.

---

## 9. Eligibility and certificates

- The API calculates attendance % and `eligible` for each participant and returns both. The UI never recomputes eligibility.
- Compare using exact fractions or integers (`attended * 100 >= threshold * counted`) to avoid floating point mistakes at exactly 95%.
- Handle zero counted sessions (show "—", not eligible).
- Administrators can add sessions during the program. Every added counted session changes each participant's percentage, so show status as **provisional** (on track / at risk / cannot reach threshold) until the program is **closed**, then mark it **final**.
- Issue certificates after close. Issuing earlier is an exception: permission, reason and audit event.
- Adding, removing or un-counting a session is audited and triggers a recalculation.
- Show **at-risk** participants during the program: those for whom the threshold is no longer reachable even if they attend every remaining session.
- Certificate: generated server-side as PDF, with name, program, dates, and a verification code. A public verify page confirms a code without exposing personal data beyond name and program.

Display example for the participant detail:

| Counted sessions | Attended | % | Status |
|---|---|---|---|
| 20 | 19 | 95.0% | Eligible |
| 20 | 18 | 90.0% | Below threshold |

---

## 10. Security features

Frontend controls shape the UI only. **The API must enforce every rule.**

| # | Feature | Note |
|---|---|---|
| 1 | httpOnly cookie auth | No tokens in JS-readable storage |
| 2 | CSRF protection | `X-CSRF-Token` on mutating requests |
| 3 | RBAC | `resource:action` checked in UI and API |
| 4 | Route guards | Redirect when permission missing |
| 5 | Idle timeout | Auto-logout for staff accounts |
| 6 | Audit logging | Scans, corrections, reveals, exports, certificate issue/revoke, login |
| 7 | Sensitive data masking | Contact and ID fields masked by default; reveal permissioned and audited |
| 8 | Input validation | Zod on every form; re-validate on server |
| 9 | QR token security | Signed, session-bound, short expiry, single use per participant per session |
| 10 | Rate limiting + lockout | Server side, on login and scan |
| 11 | Export controls | Permissioned and audited (participant data) |
| 12 | Data retention | Define how long participant data is kept and how deletion requests are handled |
| 13 | Secure headers / CSP | Server or CDN. Allow camera for your own origin: `Permissions-Policy: camera=(self)` |
| 14 | Dependency audit | `pnpm audit` in CI |

The scan page needs the camera, so do not copy a header that blocks it entirely (`camera=()`).

Participant information is personal data. In the Philippines the Data Privacy Act (RA 10173) applies. Have your compliance officer or counsel confirm consent, notice, retention and breach obligations. I'm not a lawyer.

API client with CSRF:

```ts
// src/lib/api.ts
const base = import.meta.env.VITE_API_URL;

function csrf() {
  return document.cookie.split("; ").find((c) => c.startsWith("csrf="))?.split("=")[1] ?? "";
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const res = await fetch(`${base}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(method !== "GET" ? { "X-CSRF-Token": csrf() } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401) window.location.assign("/login");
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}
```

**Done when:** every row is implemented, assigned to the backend, or marked N/A with a reason.

---

## 11. Global hooks

| Hook | Purpose |
|---|---|
| `usePermission` | `can("attendance:correct")` checks |
| `useAuth` | current user, login, logout |
| `useIdleTimeout` | auto-logout after inactivity |
| `useAuditLog` | record user actions |
| `useDebounce` | search inputs |
| `useMaskedValue` | mask and reveal sensitive values |

```ts
// src/hooks/usePermission.ts
import { useAuthStore } from "@/store/auth";

export function usePermission() {
  const permissions = useAuthStore((s) => s.user?.permissions ?? []);
  const can = (p: string) => permissions.includes("*") || permissions.includes(p);
  return { can };
}
```

```tsx
// src/components/shared/RequirePermission.tsx
import { Navigate } from "react-router-dom";
import { usePermission } from "@/hooks/usePermission";

export function RequirePermission({ permission, children }: {
  permission: string; children: React.ReactNode;
}) {
  const { can } = usePermission();
  return can(permission) ? <>{children}</> : <Navigate to="/403" replace />;
}
```

`useIdleTimeout` and `useAuditLog` follow the same pattern as your other projects; copy them from the template.

---

## 12. OpenCode kit

Verify folder and field names against the current OpenCode docs (some versions use singular folders, newer ones plural).

```
attendance-system/
├── AGENTS.md
├── opencode.json
└── .opencode/
    ├── agent/   module-builder.md · reviewer.md · security-reviewer.md · test-writer.md
    ├── command/ new-module.md · review.md
    ├── skill/   compact-ui/ · phi-safe-form/ · data-table/
    └── plugin/  guards.js
```

Reuse the agents, commands, skills and `guards.js` from your template unchanged. Suggested first module order for `/new-module`:

1. `participants` (list, form, masking)
2. `programs` then `sessions`
3. `attendance` (QR display, then scan screen)
4. `certificates`
5. `reports`, then `dashboard`

---

## 13. Build checklist

- [ ] 0-1. Project Sheet filled, open questions in Step 1 answered
- [ ] 2-3. Scaffold, Tailwind, shadcn running
- [ ] 4. Compact tokens applied; QR libraries approved
- [ ] 5-6. Folders and registry wired to sidebar and routes
- [ ] 7. Module screens and permissions defined
- [ ] 8. QR scan flow working end to end with a real phone over HTTPS
- [ ] 8a. Load test with 700+ simulated scans; venue network tested; fallback path agreed
- [ ] 14. Vercel deploy: pooled DB, SPA rewrite, env vars per environment, previews use test data
- [ ] 9. Eligibility computed by the API; boundary tests at exactly 95%
- [ ] 10-11. Security table reviewed; guards and hooks in place
- [ ] 12. OpenCode kit installed
- [ ] Tests, `pnpm audit`, production build pass

---

## 14. Deploying on Vercel

Check every limit and feature below against the current Vercel docs and your plan before committing. Limits and beta features change.

| Topic | What to do |
|---|---|
| Frontend | The Vite build deploys as static files. Add a `vercel.json` rewrite so client-side routes fall back to `index.html`, without capturing `/api/*`. |
| Backend | If the API runs on Vercel, it runs as serverless functions: stateless, short-lived, with a maximum duration. If you use a long-running backend (Express, Laravel, FastAPI server), host it elsewhere and keep only the frontend on Vercel. |
| Database connections | 700 participants scanning at once means many function instances opening connections. Use a **pooled** connection string (or a serverless-friendly driver) and keep the scan handler to one insert. |
| Database region | Place the database and the functions in the same region, as close to the venue as possible. Latency on every scan adds up. |
| QR tokens | Use stateless signed tokens (HMAC over session id and time window). No token table, no cache lookups, and every instance can validate any token. |
| Rate limiting | Per participant, stored in the database or a shared store. In-memory counters do not work across serverless instances. |
| Live scan counter | Short polling or SWR. Vercel's native WebSocket support was in public beta as of mid-2026 with a duration cap and no cross-instance guarantees, so do not build the core flow on it. |
| Background jobs | CSV import, bulk certificates and recalculation run in chunks through cron or a queue. Each invocation must finish inside the duration limit. Cron on lower plans is limited, so check the plan. |
| Certificate PDFs | Generation can be slow and memory-heavy. Generate in chunks, store the files in object storage, and watch bundle size limits for PDF libraries. |
| Secrets | Vercel environment variables, separated by Production, Preview and Development. Never commit `.env*`. |
| Previews | Preview URLs must not use the production database or real participant data. |
| HTTPS | Provided by Vercel, which also satisfies the browser camera requirement. |
| Plan | Confirm the plan's terms and limits fit a paid client project. As far as I know the free Hobby plan is meant for personal, non-commercial use, so check this. |
| Privacy | Participant data will be processed on Vercel and your database provider. Confirm hosting regions, provider agreements and retention with whoever handles RA 10173 compliance. |

**Done when:** a production deploy handles a 700-scan load test without connection errors, routes refresh correctly, and preview deployments contain no real data.

---

## Appendix — Test cases to cover

| Case | Expected |
|---|---|
| Scan a valid QR for an open session | Recorded, audit event written |
| Scan the same session twice | "Already recorded", no duplicate |
| Scan an expired token | Rejected with a clear message |
| Scan a token for a different session | Rejected |
| Participant not enrolled in the program | Rejected |
| 19 of 20 sessions | 95%, eligible |
| 18 of 20 sessions | 90%, not eligible |
| 0 counted sessions | Not eligible, no crash |
| Manual correction without a reason | Blocked |
| User without `participants:reveal` | Fields stay masked |
| Two simultaneous scans by the same participant | One record, second returns "already recorded" |
| Scan just after token rotation | Accepted inside the grace period, rejected after it |
| 700 participants scan within 2 minutes | No errors, responses stay fast |
| Many users behind one IP | Not blocked; limits apply per participant |
| Admin adds a counted session mid-program | All percentages recalculate, audit event written, statuses stay provisional |
| Close program | Eligibility becomes final; certificates can be issued |
| Paginated participant list with 700+ rows | Loads page by page; search and filters run on the server |
| CSV import with bad rows | Valid rows imported, errors reported per row |
