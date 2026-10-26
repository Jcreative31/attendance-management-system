# Project: Attendance Management System

## Overview
Web app for running sessions (trainings, seminars, workshops) and tracking participant attendance. Participants scan a QR code in every session. A participant who reaches the required attendance rate (default **95%**) becomes eligible for a certificate. Users: admins, organizers/staff who run sessions, and participants. Client/team: {{CLIENT}}.

Scale: about **700 participants** per program, usually in **one hall** (sometimes several). Administrators add sessions to a program as needed, so the session count is not fixed up front.

## Domain rules (do not change without asking)
- Attendance is recorded **only** by a valid QR scan for a specific session. No silent manual edits.
- Attendance % = sessions attended ÷ total counted sessions in the program. Round-down is not allowed; 94.9% is not 95%.
- The threshold (95%) is a **setting** per program, never a hard-coded literal in components. Default lives in one constant: `src/modules/attendance/constants.ts`.
- Eligibility and certificate issuance are decided by the **API**. The frontend only displays the result.
- A participant can be recorded once per session. Duplicate scans return "already recorded", not an error.
- Administrators add sessions to a program at any time (`sessions:create`). Adding, removing or un-counting a session changes **every** participant's percentage, so the API recomputes and writes an audit event.
- Eligibility is **provisional** while a program is open and **final** only when the program is closed. Certificates are issued after close; issuing earlier needs a permission and a reason.
- A session may carry a venue/hall label. Hall count does not change the rules: one session = one token stream, and every projector page for that session shows the same QR.
- Methods: `qr` (participant scanned the projected QR), `staff_scan` (staff scanned a participant, fallback, pending client confirmation), `manual` (correction, reason required).
- QR tokens are short-lived, signed server-side, tied to one session, and rotate. Never generate or validate tokens in the frontend.
- Manual attendance corrections (e.g. excused absence) need a permission, a required reason, and an audit event.
- Issued certificates have a unique verification code. Revoking or reissuing is audited.

## Scale rules (about 700 participants)
- The scan request stays light: validate token, insert one row, return. No percentage calculation or heavy joins inside it.
- Enforce `UNIQUE (session_id, participant_id)` in the database. A conflict means "already recorded".
- QR token rotates every 30–60 s (setting). The API also accepts the previous token for a short grace period so a scan just before a refresh is not rejected.
- Rate-limit per authenticated participant, **never per IP**: hundreds of people share the venue's Wi-Fi.
- Every list (participants, roster, attendance, certificates, audit) uses server-side pagination, search and filters. Never load all rows and filter in the browser.
- CSV import and bulk certificate issuance run as background jobs with a progress/status endpoint.
- Percentages and eligibility are computed on the server by aggregate queries (cached or materialized), recomputed when sessions or records change.
- The projector page fetches one token per rotation, reconnects with backoff, and never polls faster than the rotation interval.

## Stack
- Frontend: React + TypeScript (Vite), Tailwind CSS, shadcn/ui (compact)
- Backend: {{Node/Express | Laravel | FastAPI}}
- Database: {{PostgreSQL | MySQL}}
- Package manager: {{pnpm | npm}}
- Hosting: Vercel

## Vercel rules
- Server code is serverless and stateless: no in-memory sessions, counters, caches or rate-limit state. Use the database or a shared store.
- Open database connections through a **pooled** connection string. Hundreds of simultaneous scans must not exhaust the database.
- QR tokens are stateless signed values (HMAC over session id + time window), so validating a scan needs no token storage.
- No WebSocket dependency. Live counters use short polling (SWR or similar) at no faster than the rotation interval.
- Long work (CSV import, bulk certificates) is split into short chunks run by cron or a queue; a single invocation must finish within the function duration limit.
- Secrets live in Vercel environment variables, per environment. Preview deployments use test data only, never real participant data.
- Keep the frontend and API on the same site (same domain or subdomain) so the httpOnly cookie and CSRF header work without cross-site cookie problems.
- SPA routing needs a rewrite to `index.html` in `vercel.json`; API routes must not be caught by it.

## Commands
- Install: `pnpm install`
- Dev: `pnpm dev`
- Build: `pnpm build`
- Lint: `pnpm lint`
- Typecheck: `pnpm tsc --noEmit`
- Test: `pnpm test`

Run lint, typecheck and tests before saying a task is done.

## Structure
- `src/modules/<name>/` — one folder per module (pages, components, hooks, api.ts, types.ts)
- `src/config/modules.ts` — module registry; drives sidebar and routes
- `src/components/ui/` — shadcn, compact-edited
- `src/components/shared/` — DataTable, KpiCard, PageHeader, ConfirmDialog
- `src/hooks/` — global hooks (usePermission, useAuth, useIdleTimeout, useAuditLog)
- `src/lib/` — api client, utils

Modules: `dashboard`, `programs`, `sessions`, `participants`, `attendance`, `certificates`, `reports`, `users`, `roles`, `audit-logs`, `settings`.

## Code rules
- TypeScript strict; no `any` unless justified in a comment.
- Small components and functions; one responsibility each.
- Follow existing patterns before inventing new ones.
- Modules never import from another module's internals; share via `components/shared` or `lib`.
- Forms: React Hook Form + Zod. Lists: shared `DataTable`.
- No new dependencies without asking. Pending approval: a QR display library and a QR scanner library (see README Step 4a).

## Compact UI rules
- Controls `h-8 text-sm`; table rows `h-9`; card padding `p-3`; spacing `gap-3`; icons `size-4`.
- Base font 14px. Navy primary, slate background, amber/green accents.
- Edit `components/ui/*` instead of repeating utility classes.
- Scan screen is mobile-first: large camera view, clear success/failure state, usable one-handed.
- Projector view: full-screen, no menus or personal data; very large high-contrast QR, session name, countdown. Readable from the back of a large hall.
- Attendance status colors: green = at or above threshold, amber = at risk, red = below and cannot recover.

## Security and privacy
- Never read or edit `.env*`; never commit secrets.
- No tokens in `localStorage`/`sessionStorage`; auth is httpOnly cookie + CSRF header.
- No `dangerouslySetInnerHTML`; no `console.log` of participant data or QR tokens.
- Frontend permission checks are UX only; the API must enforce the same rules.
- Participant information is personal data. Mask contact details and IDs by default; reveal is permissioned and audited.
- Sensitive views and every create/update/delete/export send an audit event. Scans send an audit event server-side.
- Collect only the participant fields the program needs.
- If personal data is in scope (e.g. PH Data Privacy Act, RA 10173), flag anything unclear for compliance review instead of guessing.

## Testing
- Vitest + Testing Library. Cover happy path, validation, permission denied, empty/loading states.
- Attendance-specific: duplicate scan, expired token, previous token inside grace period, wrong session, participant not enrolled, exactly 95% vs just below, no sessions yet (avoid divide by zero).
- Scale-specific: concurrent duplicate scans create one record; adding a session recalculates percentages; paginated lists with 700+ rows; per-participant (not per-IP) rate limit.
- New module = tests included.

## Git
- Branches `feat/…`, `fix/…`; Conventional Commits.
- Never force-push or commit directly to `main`.

## Definition of done (per module)
- [ ] Registered in `src/config/modules.ts` with a permission key
- [ ] Screens follow compact rules
- [ ] Forms validated with Zod
- [ ] Audit events added
- [ ] Sensitive fields masked
- [ ] Tests written; lint, types, tests pass
- [ ] No secrets, debug logs, or unused code

## Do not touch
- `.env*`, lockfiles (unless asked), generated files, already-applied migrations

## Agents, commands, skills available
- Agents: `module-builder`, `reviewer`, `security-reviewer`, `test-writer`
- Commands: `/new-module <name>`, `/review`
- Skills: `compact-ui`, `phi-safe-form` (use for participant PII forms), `data-table`
