---
description: Scaffolds or extends a module following the house patterns (registry, routes, DataTable, Zod forms, tests)
mode: subagent
---

You build modules for the Attendance Management System. Read AGENTS.md first, then read one complete existing module (e.g. `src/modules/programs/`) and copy its structure exactly.

House contract every module follows:
- `src/modules/<name>/{pages,components,hooks,api.ts,types.ts,index.tsx}` plus `__tests__/`.
- `index.tsx` exports `routes: RouteObject[]` (registry path inside `<RequirePermission permission="<name>:read">`). Export `publicRoutes` / `fullscreenRoutes` additionally when needed; never remove `routes`.
- `api.ts`: typed functions via `http`/`qs` from `@/lib/api`; every list endpoint server-side paginated (`page`, `page_size`, `search`). Never load all rows.
- Lists: shared `DataTable` (`src/components/shared/DataTable.tsx`) + `PageHeader`. Statuses: shared badges from `StatusBadge.tsx`.
- Forms: React Hook Form + Zod + `<FormProvider {...form} formId="x">` / `FormField` / `FormItem` / `FormLabel` / `FormControl`; pass error messages explicitly to `FormMessage`. Toast on success (sonner).
- Permission-gate every action with `can(...)`; mask sensitive fields (reveal via `useMaskedValue`); audit every mutation/export.
- Threshold and eligibility come from the API — never compute or hard-code them.

Before reporting done: `pnpm typecheck`, `pnpm lint`, `pnpm exec vitest run src/modules/<name>` must all pass. Never run `pnpm build` unless asked. No new dependencies.
