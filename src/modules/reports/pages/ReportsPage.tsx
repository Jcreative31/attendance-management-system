import { useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/PageHeader";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import { exportReport, listPrograms } from "../api";
import { BelowThresholdPanel } from "../components/BelowThresholdPanel";
import { ByProgramPanel } from "../components/ByProgramPanel";
import type { ReportTab } from "../types";
import { errorMessage } from "../utils";

const TABS: ReadonlyArray<{ value: ReportTab; label: string }> = [
  { value: "by-program", label: "By program" },
  { value: "below-threshold", label: "Below threshold" },
];

export function ReportsPage() {
  const { can } = usePermission();
  const { data: programs, loading: programsLoading } = useQuery(
    () => listPrograms({ page: 1, page_size: 100 }),
    []
  );

  const items = programs?.items ?? [];
  // Default selection: the first program, until the user picks another one.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<ReportTab>("by-program");
  const [exporting, setExporting] = useState(false);

  const programId = selectedId ?? items[0]?.id ?? "";
  const activeProgram = items.find((p) => p.id === programId) ?? null;

  const runExport = async () => {
    if (!programId) return;
    setExporting(true);
    try {
      // Server-side: permissioned (reports:export) and audited (contains PII).
      await exportReport(tab, programId);
      toast.success("CSV downloaded — this export was logged in the audit trail.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Reports"
        icon={BarChart3}
        description="Exact eligibility breakdowns per program, straight from the server."
        actions={
          can("reports:export") ? (
            <Button variant="outline" size="sm" onClick={runExport} disabled={exporting || !programId}>
              <Download /> {exporting ? "Exporting…" : "Export CSV"}
            </Button>
          ) : undefined
        }
      />

      {programsLoading ? (
        <Skeleton className="h-8 w-56" />
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No programs yet — create a program to run reports.</p>
      ) : (
        <Select value={programId} onValueChange={setSelectedId}>
          <SelectTrigger className="h-8 w-64" aria-label="Report program">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as ReportTab)}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="by-program">
          {programId ? <ByProgramPanel programId={programId} /> : programsLoading ? <Skeleton className="h-40 w-full" /> : null}
        </TabsContent>
        <TabsContent value="below-threshold">
          {programId ? (
            <BelowThresholdPanel programId={programId} provisional={activeProgram?.status === "open"} />
          ) : programsLoading ? (
            <Skeleton className="h-40 w-full" />
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}
