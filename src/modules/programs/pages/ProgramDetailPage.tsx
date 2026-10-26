import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, CalendarRange, Info, ListChecks, Lock, Pencil, UserCheck, Users, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { KpiCard } from "@/components/shared/KpiCard";
import { PageHeader } from "@/components/shared/PageHeader";
import { ProgramStatusBadge } from "@/components/shared/StatusBadge";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import { closeProgram, getProgram } from "../api";
import { ProgramFormDialog } from "../components/ProgramFormDialog";
import { errorMessage, formatDateRange } from "../utils";

export function ProgramDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { can } = usePermission();
  const { data: program, loading, error, refetch } = useQuery(() => getProgram(id), [id]);

  const [editing, setEditing] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [closing, setClosing] = useState(false);

  const runClose = async () => {
    if (!program) return;
    setClosing(true);
    try {
      await closeProgram(program.id);
      toast.success(`"${program.name}" closed — eligibility is now final`);
      setConfirmClose(false);
      refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setClosing(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !program) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive">{error ?? "Program not found."}</p>
        <Button variant="outline" size="sm" onClick={refetch}>
          Retry
        </Button>
      </div>
    );
  }

  const canClose = program.status === "open" && can("programs:close");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumbs={[{ label: "Programs", to: "/programs" }, { label: program.name }]}
        title={program.name}
        icon={CalendarDays}
        description={`${formatDateRange(program.start_date, program.end_date)} · Threshold ${program.threshold_percent}%`}
        actions={
          <div className="flex items-center gap-2">
            <ProgramStatusBadge status={program.status} />
            {can("programs:update") && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <Pencil /> Edit
              </Button>
            )}
            {canClose && (
              <Button variant="destructive" size="sm" onClick={() => setConfirmClose(true)}>
                <Lock /> Close program
              </Button>
            )}
          </div>
        }
      />

      {program.status === "open" && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span>
            Attendance percentages are provisional while the program is open — eligibility becomes final only after
            the program is closed.
          </span>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Counted sessions"
          value={program.counted_sessions}
          icon={ListChecks}
          hint={`${program.session_count} total sessions`}
        />
        <KpiCard label="Participants" value={program.participant_count} icon={Users} />
        <KpiCard
          label="Eligible"
          value={program.eligible_count}
          icon={UserCheck}
          tone="success"
          hint={`At or above ${program.threshold_percent}%`}
        />
        <KpiCard label="At risk" value={program.at_risk_count} icon={UserX} tone="warning" hint="Below threshold" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-sm">{program.description ?? "No description."}</p>
          <p className="text-xs text-muted-foreground">{formatDateRange(program.start_date, program.end_date)}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link to={`/sessions?programId=${encodeURIComponent(program.id)}`}>
            <CalendarRange /> View sessions
          </Link>
        </Button>
      </div>

      <ProgramFormDialog
        open={editing}
        onOpenChange={setEditing}
        program={program}
        onSaved={refetch}
      />
      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close program?"
        description="Eligibility percentages will become final for every participant, and no further sessions should be added. This cannot be easily undone."
        confirmLabel="Close program"
        destructive
        loading={closing}
        onConfirm={runClose}
      />
    </div>
  );
}
