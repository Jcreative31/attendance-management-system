---
name: phi-safe-form
description: Use when building forms or views that touch participant PII (names, email, phone, IDs) — masking, reveal, minimal collection, audit
---

# PII-safe form rules

Participant information is personal data (RA 10173 in the PH context). AGENTS.md security rules apply.

1. **Collect only what the program needs** — justify every field; email/phone/organization are the defaults, IDs and addresses require a client decision.
2. **Mask by default** — the API returns masked contact values (`ab***@x.com`, `****1234`). Never unmask client-side.
3. **Reveal is permissioned + audited** — use `useMaskedValue(participantId, masked)` which calls the audited `GET /participants/:id/reveal`; render the Reveal button only with `can("participants:reveal")`; offer a Mask-again toggle.
4. **Validate with Zod** — required fields, email format, phone optional; show inline errors via `FormMessage`; never echo full PII in error or toast text (use names/codes, not contact details).
5. **No PII leaks** — no `console.log`, no PII in URLs/query strings, no PII in `document.title`, no PII in QR payloads, no PII on the projector view.
6. **Audit** — create/update/import/reveal/export must produce an audit event (server-side; add client context via `useAuditLog` where useful).
7. **Imports** — CSV import runs as a background job with a per-row error report; never import silently past validation errors.
