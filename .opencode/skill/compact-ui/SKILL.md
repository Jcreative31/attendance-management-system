---
name: compact-ui
description: Use when creating or editing UI components or pages — enforces the dense 14px admin design system (navy/slate, h-8 controls, h-9 rows)
---

# Compact UI rules

Dense admin UI. Base font is **14px** (set globally on `html`). Navy primary `#0b2a5b`, slate background `#f1f5f9`, amber `#f59e0b` / green `#16a34a` accents — tokens live in `src/index.css`; use theme classes (`text-success`, `bg-warning/10`, `text-primary`), never raw hex.

| Element | Compact setting |
|---|---|
| Buttons, inputs, selects | `h-8 text-sm px-3` (ui kit defaults — do not re-add) |
| Table rows | `h-9`; cells `px-3 py-1.5 text-sm` (ui kit defaults) |
| Card padding | `p-3` — use `<Card size="sm">` for tiles |
| Page gap | `gap-3` / `space-y-3` |
| Headings | `text-base font-semibold`; page title `text-lg` (via `PageHeader`) |
| Icon size | `size-4` |

- Edit `src/components/ui/*` for global sizing changes instead of sprinkling utilities.
- Status colors: green = at/above threshold, amber = at risk, red = below/cannot recover (`EligibilityBadge` in `shared/StatusBadge.tsx`).
- Scan screen: mobile-first, large camera view, full-width buttons, one-handed.
- Projector view: full-screen, no menus, no personal data, very large high-contrast QR (min(60vmin, 560px)), session name, countdown.
- Done when: a 5-field form and a 10-row table fit on one laptop screen without scrolling.
