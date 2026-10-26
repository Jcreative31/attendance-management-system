---
name: data-table
description: Use when building any list/roster screen — shared DataTable with server-side pagination, search and filters
---

# Data table rules

Every list uses the shared `DataTable` (`src/components/shared/DataTable.tsx`). **Server-side pagination, search and filters are mandatory** — with ~700+ participants per program, never load all rows and filter in the browser.

```tsx
<DataTable
  columns={[{ key: "name", header: "Name", cell: (r) => r.full_name }]}
  fetchPage={({ page, page_size, search }) =>
    listParticipants({ programId, page, page_size, search }) // GET with qs()
  }
  filterKey={programId}            // remount + reset to page 1 when filters change
  searchPlaceholder="Search name or code…"
  toolbar={<MyFilterSelect />}     // extra filters as toolbar content
  onRowClick={(r) => navigate(`/participants/${r.id}`)}
  rowKey={(r) => r.id}
/>
```

- `api.ts` passes `page`, `page_size`, `search` (and filter params) to the API via `qs()`; response is `Paginated<T>` `{ items, page, page_size, total }`.
- The component handles debounced search (300ms), loading skeletons, empty state (`emptyMessage`), error display and pager; do not re-implement.
- Filters that change the dataset go in `toolbar` and must be server params too; set `filterKey` to the combined filter identity.
- Sorting, when needed, is a server param — add a sortable header yourself only with an API contract for it.
- Row actions are permission-gated (`can(...)`) and destructive ones use `ConfirmDialog`.
