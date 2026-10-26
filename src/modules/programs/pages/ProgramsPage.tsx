import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { ProgramStatusBadge } from "@/components/shared/StatusBadge";
import { usePermission } from "@/hooks/usePermission";
import type { Program } from "@/types/domain";
import { ProgramFormDialog } from "../components/ProgramFormDialog";
import { closeProgram, deleteProgram, listPrograms } from "../api";
import type { ProgramStatusFilter } from "../types";
import { errorMessage, formatDateRange } from "../utils";

const FILTERS: ReadonlyArray<{ value: ProgramStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

export function ProgramsPage() {
  const navigate = useNavigate();
  const { can } = usePermission();

  const [status, setStatus] = useState<ProgramStatusFilter>("all");
  // Bumped after mutations so the server-paginated table refetches.
  const [refreshKey, setRefreshKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Program | null>(null);
  const [closing, setClosing] = useState<Program | null>(null);
  const [deleting, setDeleting] = useState<Program | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => setRefreshKey((k) => k + 1);

  const runClose = async () => {
    if (!closing) return;
    setBusy(true);
    try {
      await closeProgram(closing.id);
      toast.success(`"${closing.name}" closed — eligibility is now final`);
      setClosing(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const runDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await deleteProgram(deleting.id);
      toast.success(`"${deleting.name}" deleted`);
      setDeleting(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<Program>[] = [
    {
      key: "name",
      header: "Program",
      cell: (p) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{p.name}</span>
          {p.description && <span className="truncate text-xs text-muted-foreground">{p.description}</span>}
        </div>
      ),
    },
    {
      key: "dates",
      header: "Dates",
      cell: (p) => <span className="text-xs whitespace-nowrap">{formatDateRange(p.start_date, p.end_date)}</span>,
    },
    { key: "threshold", header: "Threshold", cell: (p) => `${p.threshold_percent}%` },
    { key: "sessions", header: "Sessions", cell: (p) => p.session_count },
    { key: "participants", header: "Participants", cell: (p) => p.participant_count.toLocaleString() },
    { key: "status", header: "Status", cell: (p) => <ProgramStatusBadge status={p.status} /> },
    {
      key: "actions",
      header: "",
      className: "w-0",
      cell: (p) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {can("programs:update") && (
            <Button variant="ghost" size="icon-xs" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>
              <Pencil />
            </Button>
          )}
          {can("programs:close") && p.status === "open" && (
            <Button variant="ghost" size="icon-xs" aria-label={`Close ${p.name}`} onClick={() => setClosing(p)}>
              <Lock />
            </Button>
          )}
          {can("programs:delete") && (
            <Button variant="ghost" size="icon-xs" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)}>
              <Trash2 />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Programs"
        icon={CalendarDays}
        description="Attendance programs, each with its own eligibility threshold setting."
        actions={
          can("programs:create") ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              <Plus /> New program
            </Button>
          ) : undefined
        }
      />

      <DataTable<Program>
        columns={columns}
        fetchPage={({ page, page_size, search }) => listPrograms({ page, page_size, search, status })}
        filterKey={`${status}:${refreshKey}`}
        rowKey={(p) => p.id}
        searchPlaceholder="Search programs…"
        emptyMessage="No programs found."
        onRowClick={(p) => navigate(`/programs/${p.id}`)}
        toolbar={
          <Tabs value={status} onValueChange={(v) => setStatus(v as ProgramStatusFilter)}>
            <TabsList>
              {FILTERS.map((f) => (
                <TabsTrigger key={f.value} value={f.value}>
                  {f.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
      />

      <ProgramFormDialog open={creating} onOpenChange={setCreating} onSaved={refresh} />
      <ProgramFormDialog
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
        program={editing}
        onSaved={refresh}
      />
      <ConfirmDialog
        open={closing !== null}
        onOpenChange={(o) => {
          if (!o) setClosing(null);
        }}
        title="Close program?"
        description={`"${closing?.name ?? ""}" will be finalized: eligibility percentages become final for every participant, and no further sessions should be added. This cannot be easily undone.`}
        confirmLabel="Close program"
        destructive
        loading={busy}
        onConfirm={runClose}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title="Delete program?"
        description={`"${deleting?.name ?? ""}" will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={runDelete}
      />
    </div>
  );
}
