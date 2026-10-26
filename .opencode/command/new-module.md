---
description: Scaffolds a new module (folder, registry entry, routes, list page, tests) following the house patterns
mode: subagent
---

Build a new module named `$ARGUMENTS` for the Attendance Management System.

Follow AGENTS.md exactly. Steps:

1. **Registry** — add one entry to `src/config/modules.ts` with `key`, `label`, `path`, `icon` (lucide), `group` (Operations | Participants | Governance | Administration) and `permission` (`<module>:read`). The sidebar and router pick it up automatically.
2. **Folder** — create `src/modules/$ARGUMENTS/{pages,components,hooks}` plus `api.ts`, `types.ts`, `index.tsx`.
3. **Routes** — `index.tsx` exports `routes: RouteObject[]` with the registry path wrapped in `<RequirePermission permission="<module>:read">`. Add `publicRoutes` / `fullscreenRoutes` exports only if the module needs unauthenticated or full-screen pages.
4. **API layer** — typed functions in `api.ts` via `http`/`qs` from `@/lib/api`. Endpoints must be server-side paginated (`page`, `page_size`, `search`); never fetch all rows.
5. **List page** — always the shared `DataTable` (`src/components/shared/DataTable.tsx`) with a `PageHeader`. Compact UI rules: h-8 controls, h-9 rows, gap-3, p-3, text-sm.
6. **Forms** — React Hook Form + Zod + the house Form wrapper: `<FormProvider {...form} formId="x">`, `FormField`, `FormItem`, `FormLabel`, `FormControl`; pass `form.formState.errors.<name>?.message` explicitly to `FormMessage`. Toast on success via `sonner`.
7. **Permissions** — hide every action the user lacks with `can("<module>:<action>")` from `usePermission`. Frontend checks are UX only; the API enforces.
8. **Sensitive fields** — mask by default; reveal only via the permissioned, audited endpoint (`useMaskedValue`).
9. **Audit** — every create/update/delete/export/correction sends an audit event (the API does this server-side; UI actions may add client context via `useAuditLog`).
10. **Tests** — vitest + Testing Library in `src/modules/$ARGUMENTS/__tests__/`: happy path, empty state, validation, permission-denied. Mock the module's `api.ts` with `vi.mock`. Run `pnpm exec vitest run src/modules/$ARGUMENTS`.

Finish with: `pnpm typecheck`, `pnpm lint`, `pnpm test` — all must pass before reporting done.
