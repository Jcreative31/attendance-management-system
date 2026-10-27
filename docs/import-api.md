# Import API — Application Form → Program Enrollments

Contract for the MYC 2026 Application Form import pipeline (Google Form → Spreadsheet → CSV/XLSX upload → validated staged rows → committed as Enrollments). The dev mock in `src/lib/mock/import.ts` implements this contract exactly; a real backend must match it so the frontend needs no changes.

- Frontend driver: `src/modules/participants/hooks/useImportCommit.ts` (chunked commit loop).
- Shared validation: `src/modules/participants/validation.ts` (Zod) — the server must reuse the same rules.
- Exactly **six** endpoints. Nothing else is called.

## Flow

```
Choose Program → POST upload (parse + auto-map + validate + stage)
             → GET batch / GET rows (preview, masked)
             → edit mapping? → DELETE previous batch + POST upload again
             → POST commit (chunk ×N until status ≠ "committing")
             → result (created / updated / skipped / failed)
```

Nothing is written before the first `POST /imports/:id/commit`.

## Endpoints

All require an authenticated session (httpOnly cookie + `X-CSRF-Token` on writes) and permission **`participants:import`** unless noted. Errors use `{ "code": string, "message": string }`.

### 1. `POST /programs/:id/imports` — upload & stage

`multipart/form-data`:

| field | type | notes |
|---|---|---|
| `file` | file | `.csv`, `.txt`, `.xlsx` — max 10 MB (`MAX_UPLOAD_BYTES`) |
| `mapping` | string (JSON) | optional `ColumnMapping` — saved mapping for the program; omit to auto-match |

Server: strip BOM, parse UTF-8, detect headers, auto-map via header aliases (`HEADER_ALIASES`), apply the provided mapping over the auto-map, validate **every** row, stage rows with `raw_row` + `cells` for the authoritative commit.

**201 → `ImportUploadResult`**

```jsonc
{
  "batch": {
    "id": "imp_…", "program_id": "prog_…", "program_name": "…",
    "file_name": "myc-form.csv", "uploaded_by": "…",
    "status": "staged",              // staged | committing | committed | cancelled
    "total_rows": 700, "valid_rows": 690, "duplicate_rows": 5, "error_rows": 5,
    "committed_rows": 0,             // chunk cursor
    "mapping": { 0: "source_timestamp", 1: "email", … },
    "duplicate_strategy": "skip",
    "created_at": "ISO", "committed_at": null
  },
  "headers": ["Timestamp", "Email Address", …]   // in column order
}
```

Errors: `400` unsupported file / no data rows / header-only / >10 MB · `403` no permission · `404` unknown program.

### 2. `GET /imports/:batchId` — status

**200 → `ImportBatch`** (shape as above). Used for progress and for resuming after a page reload: if `status === "committing"`, the client keeps calling commit.

### 3. `GET /imports/:batchId/rows?status=&page=&page_size=`

`status`: `all | valid | duplicate | error` (default `all`). Paginated `Paginated<ImportRowPreview>`.

```jsonc
{
  "row_number": 2,                  // spreadsheet row (header = 1)
  "status": "valid",                // valid | duplicate | error
  "full_name": "Juan Dela Cruz",
  "email": "ma*****@example.com",   // masked unless participants:reveal
  "province": "South Cotabato", "municipality": "Koronadal",
  "representation": "Young Professional", "organization": "…",
  "message": null                   // field errors / duplicate reason — never raw values
}
```

### 4. `GET /imports/:batchId/errors.csv`

CSV, one line per **field** error: `row,field,message` (e.g. `2,phone,Phone must be a PH mobile number like 09XXXXXXXXX`). No raw cell values. Audited server-side (`participants.import_errors_export`-style event).

### 5. `POST /imports/:batchId/commit` — chunked write

Body:

```jsonc
{ "duplicate_strategy": "skip", "mapping": { /* optional, authoritative for the first chunk */ } }
```

Semantics:

- **First invocation** (`committed_rows === 0`): re-validate all rows from stored `cells` with the latest mapping (so an edited mapping is honored even if the UI skipped re-upload), then write one chunk (`IMPORT_CHUNK_SIZE = 100`) — one short serverless invocation (Vercel rule).
- **Later invocations**: resume the cursor and write the next chunk. The client repeats the call while `batch.status === "committing"` (`useImportCommit` pauses ~150 ms between calls so progress can paint).
- Re-posting after completion is idempotent: nothing left to process, counts unchanged.

**200 → `ImportCommitResult`** — cumulative counts for the whole batch:

```jsonc
{ "batch": { /* ImportBatch, status committing|committed */ },
  "created": 690, "updated": 3, "skipped": 5, "failed": 2 }
```

Errors: `409` batch cancelled/unknown state · `403` no permission.

### 6. `DELETE /imports/:batchId` — discard

Removes the staged batch and purges its `raw_row`/`cells`. **200** on success, **409** once the batch is committed (enrollments are real data). Audited.

## Duplicate handling (identity = normalized email)

| case | `skip` (default) | `update` |
|---|---|---|
| same email twice **inside the file** | first row wins, the rest are `duplicate` (always, regardless of strategy) | same |
| email already enrolled in another program | row stays `valid`; commit **enrolls** into the chosen program (profile untouched) | enroll + overwrite the stored profile fields |
| email already enrolled in this program | `valid`, skipped at commit (counted in `skipped`) | profile updated, counted in `updated` |

No duplicate ever creates a second participant row — the database enforces uniqueness and a conflict means "already recorded", not an error.

## Validation rules (identical for preview and commit)

- Trim + collapse internal whitespace on all text.
- Title-case names **only** when the value is all-caps or all-lowercase; mixed case is preserved (ñ and other UTF-8 letters untouched).
- `phone` → normalized `09XXXXXXXXX` (PH mobile); anything else is a field error.
- `province` → closed list of 8 Region 12 provinces; unknown values are field errors.
- `birthday` → strict `MM/DD/YYYY` (form format) or ISO `YYYY-MM-DD`. First part > 12 ⇒ ambiguous DD/MM ⇒ error. Impossible dates, future dates, age outside 5–110 ⇒ error.
- `gender`, `representation` → normalized to the known options.
- `facebook_url` → must be an `http(s)` `facebook.com` URL; **never fetched** (stored as given after normalization).
- `organization` + `position` are **required when `representation = "Young Professional"`**.
- Required fields: email, first/middle-less name (first + last), birthday, phone, gender, region, province, municipality, representation, facebook_url.
- `Timestamp` column → `source_timestamp`. Unmapped columns → `extra` JSON keyed by original header.

## PII (RA 10173 / Data Privacy Act)

- Preview rows and list/detail responses arrive **masked** unless the viewer has `participants:reveal` (reveal = one audited call, `GET /participants/:id/reveal`).
- Masks: email `ma*****@example.com` · phone `****1234` · birthday `2000-**-**` (year kept) · facebook `https://www.facebook.com/••••••`.
- `errors.csv` and audit messages contain **no raw cell values and no email addresses** — only row numbers, field names and messages.
- `raw_row` and `cells` are **purged when the batch closes** (`RAW_ROW_RETENTION_DAYS = 0`): on commit completion, on discard, and by the retention sweeper for abandoned batches.
- Audit events: `participants.import_staged` (upload), `participants.import` (commit — counts only), export of `errors.csv`, discard. Participant create/update during commit is audited per row with the participant code, never the row content.

## Backend must implement (mock-parity checklist)

The mock runs in-browser and cuts corners a real server cannot:

1. **Authoritative server-side parsing/validation** — never trust client-sent rows; the client only sends the file (or mapping) and drives the commit loop.
2. **Stateless/serverless**: batches live in the database (no in-memory state); pooled connections only.
3. **Chunk size ≤ 100 rows per invocation**; a queue/cron must be able to finish the remaining chunks even if the browser disappears (`status` stays `committing` until done).
4. **DB uniqueness**: unique participant identity on normalized email (and per-program enrollment uniqueness) so concurrent/duplicate commits collapse to one row.
5. **Recompute program eligibility percentages** after enrollments change (aggregate query/materialized value) and write the corresponding audit event — commit itself must not compute percentages per row (700-participant scale).
6. **Masking on every response**; reveal permissioned + audited; rate-limit reveal per user.
7. **Rate limits** on upload/commit per authenticated user, never per IP (shared venue Wi-Fi).
8. **File hardening**: 10 MB cap, UTF-8 + BOM, `.csv/.txt/.xlsx` only; parse XLSX with SheetJS (or equivalent) — no formula/macros execution; never execute or fetch content from cells (facebook links included).
9. **Server-side pagination/search** on `rows` (never return all rows at once).
10. **Retention sweeper** deleting `raw_row`/`cells` of batches stuck in `staged` after a short TTL (hours, not days).
11. Keep the API on the same site as the frontend (httpOnly cookie + CSRF header, no cross-site cookies).

## Client-side state (not part of the API)

- Last-used mapping per program: `localStorage["myc.import.mapping.<programId>"]`.
- The client parses the file **only** to read headers for the mapping UI; validation shown in preview always comes from the server.

## Backend-pending (documented placeholder)

- **"Send personal codes"** — issuing/delivering each participant's personal code after import is a visual placeholder in the result step; it needs a notification/issuance endpoint that does not exist yet (blocked until the backend defines it).
