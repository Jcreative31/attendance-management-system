import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckIcon, ListChecks, MonitorPlay, Pencil, Play, Plus, Square, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { SessionStatusBadge } from "@/components/shared/StatusBadge";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { Session } from "@/types/domain";
import { closeSession, deleteSession, listPrograms, listSessions, openSession } from "../api";
import { SessionFormDialog } from "../components/SessionFormDialog";
import type { SessionStatusFilter } from "../types";
import { errorMessage, formatSessionTime } from "../utils";

const STATUS_TABS: Array<{ value: SessionStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "open", label: "Open" },
  { value: "closed", label: "Closed" },
];

const ALL_PROGRAMS = "__all__";

type ConfirmAction = { kind: "open" | "close" | "delete"; session: Session } | null;

/** Sessions list: server-paginated table with program/status filters. */
export function SessionsPage() {
  const navigate = useNavigate();
  const { can } = usePermission();
  const [programId, setProgramId] = useState(ALL_PROGRAMS);
  const [status, setStatus] = useState<SessionStatusFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Session | null>(null);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const programsQuery = useQuery(listPrograms, []);
  const programs = useMemo(() => programsQuery.data?.items ?? [], [programsQuery.data]);
  const bump = () => setRefreshTick((t) => t + 1);

  const fetchPage = (params: { page: number; page_size: number; search?: string }) =>
    listSessions({
      ...params,
      programId: programId === ALL_PROGRAMS ? undefined : programId,
      status,
    });

  async function runConfirmAction() {
    if (!confirm) return;
    const { kind, session } = confirm;
    setConfirmPending(true);
    try {
      if (kind === "open") {
        await openSession(session.id);
        toast.success(`“${session.title}” is open — scanning enabled`);
      } else if (kind === "close") {
        await closeSession(session.id);
        toast.success(`“${session.title}” closed`);
      } else {
        await deleteSession(session.id);
        toast.success("Session deleted");
      }
      setConfirm(null);
      bump();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setConfirmPending(false);
    }
  }

  const columns: DataTableColumn<Session>[] = [
    {
      key: "title",
      header: "Session",
      cell: (s) => <span className="font-medium">{s.title}</span>,
    },
    { key: "program", header: "Program", cell: (s) => <span className="text-muted-foreground">{s.program_name}</span> },
    { key: "when", header: "Date & time", cell: (s) => formatSessionTime(s.starts_at, s.ends_at) },
    { key: "venue", header: "Venue", cell: (s) => s.venue ?? <span className="text-muted-foreground">—</span> },
    { key: "status", header: "Status", cell: (s) => <SessionStatusBadge status={s.status} /> },
    {
      key: "counted",
      header: "Counted",
      className: "text-center",
      cell: (s) =>
        s.counts_toward_total ? (
          <CheckIcon className="mx-auto size-4 text-success" aria-label="Counts toward total" />
        ) : (
          <span className="text-muted-foreground" aria-label="Not counted">
            —
          </span>
        ),
    },
    {
      key: "progress",
      header: "Scanned / enrolled",
      cell: (s) => (
        <span className="tabular-nums">
          {s.scanned_count} / {s.enrolled_count}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-0 text-right",
      cell: (s) => (
        <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {can("sessions:update") && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Edit ${s.title}`}
              onClick={() => {
                setEditing(s);
                setFormOpen(true);
              }}
            >
              <Pencil />
            </Button>
          )}
          {can("sessions:open") && s.status !== "open" && (
            <Button variant="ghost" size="icon-xs" aria-label={`Open ${s.title}`} onClick={() => setConfirm({ kind: "open", session: s })}>
              <Play />
            </Button>
          )}
          {can("sessions:open") && s.status === "open" && (
            <Button variant="ghost" size="icon-xs" aria-label={`Close ${s.title}`} onClick={() => setConfirm({ kind: "close", session: s })}>
              <Square />
            </Button>
          )}
          {can("sessions:open") && s.status === "open" && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Projector view for ${s.title}`}
              onClick={() => navigate(`/sessions/${s.id}/projector`)}
            >
              <MonitorPlay />
            </Button>
          )}
          {can("sessions:create") && (
            <Button variant="ghost" size="icon-xs" aria-label={`Delete ${s.title}`} onClick={() => setConfirm({ kind: "delete", session: s })}>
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
        title="Sessions"
        icon={ListChecks}
        description="One QR token stream per session; open a session to start scanning."
        actions={
          can("sessions:create") && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus /> New session
            </Button>
          )
        }
      />

      <DataTable<Session>
        columns={columns}
        fetchPage={fetchPage}
        filterKey={`${programId}:${status}:${refreshTick}`}
        searchPlaceholder="Search sessions…"
        emptyMessage="No sessions match the current filters."
        rowKey={(s) => s.id}
        onRowClick={(s) => navigate(`/sessions/${s.id}`)}
        toolbar={
          <>
            <Select value={programId} onValueChange={setProgramId}>
              <SelectTrigger size="sm" className="w-52 text-sm" aria-label="Filter by program">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_PROGRAMS}>All programs</SelectItem>
                {programs.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Tabs value={status} onValueChange={(v) => setStatus(v as SessionStatusFilter)}>
              <TabsList>
                {STATUS_TABS.map((t) => (
                  <TabsTrigger key={t.value} value={t.value} className="text-xs">
                    {t.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </>
        }
      />

      <SessionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        session={editing}
        onSaved={bump}
      />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={
          confirm?.kind === "open"
            ? "Open this session?"
            : confirm?.kind === "close"
              ? "Close this session?"
              : "Delete this session?"
        }
        description={
          confirm?.kind === "open"
            ? "Scanning becomes available immediately and every projector shows its QR."
            : confirm?.kind === "close"
              ? "Scanning stops; recorded attendance is kept."
              : "The session and its attendance records are removed. Percentages recalculate for everyone (audited)."
        }
        confirmLabel={confirm?.kind === "delete" ? "Delete" : confirm?.kind === "open" ? "Open session" : "Close session"}
        destructive={confirm?.kind === "delete"}
        loading={confirmPending}
        onConfirm={runConfirmAction}
      />
    </div>
  );
}
