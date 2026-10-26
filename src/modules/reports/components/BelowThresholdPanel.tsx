import { DataTable } from "@/components/shared/DataTable";
import { getBelowThreshold } from "../api";
import type { ReportRow } from "../types";
import { reportColumns } from "./reportColumns";

interface BelowThresholdPanelProps {
  programId: string;
  /** Statuses are provisional while the program is open. */
  provisional: boolean;
}

/** Server-paginated list of at-risk / cannot-recover / below-threshold rows. */
export function BelowThresholdPanel({ programId, provisional }: BelowThresholdPanelProps) {
  return (
    <DataTable<ReportRow>
      columns={reportColumns(provisional)}
      fetchPage={({ page, page_size, search }) => getBelowThreshold({ programId, page, page_size, search })}
      filterKey={programId}
      rowKey={(r) => r.participant_code}
      searchPlaceholder="Search name or code…"
      emptyMessage="No participants are below the threshold."
    />
  );
}
