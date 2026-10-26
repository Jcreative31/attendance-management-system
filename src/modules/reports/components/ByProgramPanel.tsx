import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useQuery } from "@/hooks/useQuery";
import { getByProgram } from "../api";
import type { ByProgramReport } from "../types";
import { DistributionBar } from "./DistributionBar";
import { reportColumns } from "./reportColumns";
import { SummaryKpis } from "./SummaryKpis";

/**
 * Rows are rendered/sliced client-side ONLY on this tab: GET /reports/by-program
 * is a summary endpoint whose rows are capped at 500 server-side (the summary
 * buckets still cover every participant). Real server-side pagination lives on
 * the Below threshold tab, which uses the shared DataTable.
 */
const CLIENT_ROW_LIMIT = 100;

function PanelSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
      <Skeleton className="h-2 w-full" />
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </div>
    </div>
  );
}

function summaryTotal(report: ByProgramReport): number {
  return Object.values(report.summary).reduce((sum, n) => sum + n, 0);
}

export function ByProgramPanel({ programId }: { programId: string }) {
  const { data, loading, error } = useQuery(() => getByProgram(programId), [programId]);

  if (loading) return <PanelSkeleton />;
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) return null;

  const total = summaryTotal(data);
  if (total === 0) {
    return (
      <p className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">
        No participants are enrolled in this program yet.
      </p>
    );
  }

  const columns = reportColumns(data.program.status === "open");
  const visible = data.rows.slice(0, CLIENT_ROW_LIMIT);

  return (
    <div className="flex flex-col gap-3">
      <SummaryKpis summary={data.summary} thresholdPercent={data.program.threshold_percent} />
      <DistributionBar summary={data.summary} />

      <div className="overflow-x-auto rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((c) => (
                <TableHead key={c.key} className={c.className}>
                  {c.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((row) => (
              <TableRow key={row.participant_code}>
                {columns.map((c) => (
                  <TableCell key={c.key} className={c.className}>
                    {c.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <p className="text-xs text-muted-foreground">
        Showing {visible.length} of {total} participants.
        {data.rows.length > visible.length && " The summary endpoint caps rows at 500 — use the Below threshold tab for a paginated list, or export the CSV."}
      </p>
    </div>
  );
}
