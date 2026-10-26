import type { DataTableColumn } from "@/components/shared/DataTable";
import { EligibilityBadge } from "@/components/shared/StatusBadge";
import type { ReportRow } from "../types";
import { formatPercent } from "../utils";

/**
 * Column definitions shared by both report tabs so the lists never drift.
 * `provisional` marks eligibility badges as provisional while the program is open.
 */
export function reportColumns(provisional: boolean): DataTableColumn<ReportRow>[] {
  return [
    {
      key: "code",
      header: "Code",
      className: "whitespace-nowrap",
      cell: (r) => <span className="font-mono text-xs">{r.participant_code}</span>,
    },
    {
      key: "name",
      header: "Name",
      cell: (r) => <span className="block truncate font-medium">{r.full_name}</span>,
    },
    {
      key: "organization",
      header: "Organization",
      cell: (r) => <span className="text-xs text-muted-foreground">{r.organization ?? "—"}</span>,
    },
    {
      key: "attended",
      header: "Attended",
      className: "whitespace-nowrap",
      cell: (r) => (
        <span className="tabular-nums">
          {r.attended} / {r.counted_sessions}
        </span>
      ),
    },
    {
      key: "percent",
      header: "Percent",
      className: "whitespace-nowrap",
      cell: (r) => <span className="tabular-nums">{formatPercent(r.percent)}</span>,
    },
    {
      key: "status",
      header: "Eligibility",
      cell: (r) => <EligibilityBadge status={r.status} provisional={provisional} />,
    },
  ];
}
