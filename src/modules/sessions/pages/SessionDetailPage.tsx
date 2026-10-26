import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Calculator, Clock, ListChecks, MonitorPlay, Pencil, Play, Square, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { KpiCard } from "@/components/shared/KpiCard";
import { PageHeader } from "@/components/shared/PageHeader";
import { SessionStatusBadge } from "@/components/shared/StatusBadge";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { AttendanceRecord } from "@/types/domain";
import { closeSession, deleteSession, getSession, listRoster, openSession } from "../api";
import { SessionFormDialog } from "../components/SessionFormDialog";
import { METHOD_LABELS, errorMessage, formatDateTime, formatSessionTime } from "../utils";

type ConfirmAction = "open" | "close" | "delete" | null;

const METHOD_BADGES: Record<string, string> = {
  qr: "bg-primary/10 text-primary border-primary/20",
  staff_scan: "bg-warning/10 text-warning border-warning/20",
  manual: "bg-secondary text-secondary-foreground border-border",
};

/** Session detail: status KPIs, open/close controls and the attendance roster. */
export function SessionDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { can } = usePermission();
  const sessionQuery = useQuery(() => getSession(id), [id]);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const session = sessionQuery.data;

  const rosterColumns: DataTableColumn<AttendanceRecord>[] = [
    {
      key: "participant",
      header: "Participant",
      cell: (a) => (
        <div className="flex flex-col leading-tight">
          <span className="font-medium">{a.participant_name}</span>
          <span className="text-[11px] text-muted-foreground">{a.participant_code}</span>
        </div>
      ),
    },
    {
      key: "method",
      header: "Method",
      cell: (a) => (
        <span
          className={`inline-flex items-center rounded border px-1.5 py-0 text-[11px] font-medium ${METHOD_BADGES[a.method] ?? METHOD_BADGES.manual}`}
        >
          {METHOD_LABELS[a.method] ?? a.method}
        </span>
      ),
    },
    { key: "scanned_at", header: "Scanned at", cell: (a) => formatDateTime(a.scanned_at) },
    {
      key: "late",
      header: "Late",
      cell: (a) =>
        a.late ? (
          <span className="font-medium text-warning">Yes</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "correction",
      header: "Correction",
      cell: (a) => a.correction_reason ?? <span className="text-muted-foreground">—</span>,
    },
  ];

  async function runConfirmAction() {
    if (!session || !confirm) return;
    setConfirmPending(true);
    try {
      if (confirm === "open") {
        await openSession(session.id);
        toast.success(`“${session.title}” is open — scanning enabled`);
      } else if (confirm === "close") {
        await closeSession(session.id);
        toast.success(`“${session.title}” closed`);
      } else {
        await deleteSession(session.id);
        toast.success("Session deleted");
        navigate("/sessions");
        return;
      }
      sessionQuery.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setConfirmPending(false);
      setConfirm(null);
    }
  }

  if (sessionQuery.loading && !session) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-destructive">{sessionQuery.error ?? "Session not found."}</p>
        <Link to="/sessions" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" /> Back to sessions
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumbs={[{ label: "Sessions", to: "/sessions" }, { label: session.title }]}
        title={session.title}
        icon={ListChecks}
        description={`${session.program_name}${session.venue ? ` · ${session.venue}` : ""} · ${formatSessionTime(session.starts_at, session.ends_at)}`}
        actions={
          <>
            <SessionStatusBadge status={session.status} />
            {can("sessions:update") && (
              <Button variant="outline" size="sm" onClick={() => setFormOpen(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {can("sessions:open") && session.status === "draft" && (
              <Button size="sm" onClick={() => setConfirm("open")}>
                <Play /> Open session
              </Button>
            )}
            {can("sessions:open") && session.status === "open" && (
              <Button variant="outline" size="sm" onClick={() => setConfirm("close")}>
                <Square /> Close session
              </Button>
            )}
            {can("sessions:open") && session.status === "open" && (
              <Button variant="outline" size="sm" asChild>
                <Link to={`/sessions/${session.id}/projector`}>
                  <MonitorPlay /> Open projector view
                </Link>
              </Button>
            )}
            {can("sessions:create") && (
              <Button variant="destructive" size="sm" onClick={() => setConfirm("delete")}>
                <Trash2 /> Delete
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <KpiCard
          label="Scanned of enrolled"
          value={`${session.scanned_count} / ${session.enrolled_count}`}
          icon={Users}
          hint={session.scanned_count === 0 ? "No scans yet" : undefined}
          tone={session.enrolled_count > 0 && session.scanned_count / session.enrolled_count >= 0.9 ? "success" : "default"}
        />
        <KpiCard
          label="Late cut-off"
          value={session.late_after ? formatDateTime(session.late_after) : "None"}
          icon={Clock}
          hint={session.late_after ? "Scans after this time are marked late" : "Late arrivals always accepted"}
        />
        <KpiCard
          label="Counts toward total"
          value={session.counts_toward_total ? "Yes" : "No"}
          icon={Calculator}
          hint={
            session.counts_toward_total
              ? "Counts in every participant's percentage"
              : "Excluded — changing this recalculates percentages (audited)"
          }
          tone={session.counts_toward_total ? "default" : "warning"}
        />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold">Attendance roster</h2>
        <DataTable<AttendanceRecord>
          columns={rosterColumns}
          fetchPage={(params) => listRoster(session.id, params)}
          filterKey={session.id}
          searchPlaceholder="Search participant…"
          emptyMessage="No attendance recorded for this session yet."
          rowKey={(a) => a.id}
          defaultPageSize={10}
        />
      </div>

      <SessionFormDialog open={formOpen} onOpenChange={setFormOpen} session={session} onSaved={sessionQuery.refetch} />

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "open" ? "Open this session?" : confirm === "close" ? "Close this session?" : "Delete this session?"}
        description={
          confirm === "open"
            ? "Scanning becomes available immediately and every projector shows its QR."
            : confirm === "close"
              ? "Scanning stops; recorded attendance is kept."
              : "The session and its attendance records are removed. Percentages recalculate for everyone (audited)."
        }
        confirmLabel={confirm === "delete" ? "Delete" : confirm === "open" ? "Open session" : "Close session"}
        destructive={confirm === "delete"}
        loading={confirmPending}
        onConfirm={runConfirmAction}
      />
    </div>
  );
}
