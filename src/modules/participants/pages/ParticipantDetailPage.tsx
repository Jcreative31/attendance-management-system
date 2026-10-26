import { useState } from "react";
import { useParams } from "react-router-dom";
import { Eye, EyeOff, Mail, Phone, Pencil, User, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EligibilityBadge } from "@/components/shared/StatusBadge";
import { PageHeader } from "@/components/shared/PageHeader";
import { useMaskedValue } from "@/hooks/useMaskedValue";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { AttendanceRecord } from "@/types/domain";
import { getParticipant, listParticipantAttendance } from "../api";
import { ParticipantFormDialog } from "../components/ParticipantFormDialog";
import { formatDateTime } from "../utils";

/** Provisional statuses: the program is still open, so eligibility can shift. */
const PROVISIONAL = new Set(["on_track", "at_risk", "cannot_recover"]);

export function ParticipantDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { can } = usePermission();
  const { data: participant, loading, error, refetch } = useQuery(() => getParticipant(id), [id]);

  // History needs attendance:read; a 403 just hides the section.
  const history = useQuery(
    () => listParticipantAttendance(id),
    [id]
  );

  const [editing, setEditing] = useState(false);

  if (loading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-72" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !participant) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm text-destructive">{error ?? "Participant not found."}</p>
        <Button variant="outline" size="sm" onClick={refetch}>
          Retry
        </Button>
      </div>
    );
  }

  const records: AttendanceRecord[] = history.data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        breadcrumbs={[{ label: "Participants", to: "/participants" }, { label: participant.full_name }]}
        title={participant.full_name}
        icon={User}
        description={`${participant.participant_code}${
          participant.organization ? ` · ${participant.organization}` : ""
        }`}
        actions={
          can("participants:update") && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil /> Edit
            </Button>
          )
        }
      />

      <ContactSection participantId={participant.id} email={participant.email} phone={participant.phone} />

      <section className="flex flex-col gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-medium">
          <Users className="size-4 text-primary" /> Program attendance
        </h2>
        {participant.attendance.length === 0 ? (
          <p className="rounded-lg border bg-card px-3 py-4 text-center text-sm text-muted-foreground">
            Not enrolled in any program yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {participant.attendance.map((a) => (
              <div key={a.program_id} className="flex flex-col gap-2 rounded-lg border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-sm font-medium">{a.program_name}</span>
                  <EligibilityBadge status={a.status} provisional={PROVISIONAL.has(a.status)} />
                </div>
                <div className="text-2xl font-semibold leading-none">
                  {a.percent === null ? "—" : `${a.percent}%`}
                </div>
                <p className="text-xs text-muted-foreground">
                  {a.attended} of {a.counted_sessions} counted sessions · threshold {a.threshold_percent}%
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">Attendance history</h2>
        {history.error ? (
          <p className="rounded-lg border bg-card px-3 py-4 text-center text-sm text-muted-foreground">
            {history.error}
          </p>
        ) : history.loading ? (
          <Skeleton className="h-32 w-full" />
        ) : records.length === 0 ? (
          <p className="rounded-lg border bg-card px-3 py-4 text-center text-sm text-muted-foreground">
            No recorded sessions yet.
          </p>
        ) : (
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Session</TableHead>
                  <TableHead>Scanned</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead className="w-0">Late</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-sm">{r.session_title}</TableCell>
                    <TableCell className="text-xs whitespace-nowrap">{formatDateTime(r.scanned_at)}</TableCell>
                    <TableCell className="text-xs">{r.method.replace("_", " ")}</TableCell>
                    <TableCell className="text-xs">{r.late ? "Yes" : "No"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <ParticipantFormDialog
        open={editing}
        onOpenChange={setEditing}
        participant={participant}
        onSaved={refetch}
      />
    </div>
  );
}

function ContactSection({
  participantId,
  email,
  phone,
}: {
  participantId: string;
  email: string;
  phone: string;
}) {
  const { can } = usePermission();
  const masked = useMaskedValue(participantId, { email, phone });

  // A masked value contains a run of asterisks — used only to hint "reveal".
  const isMasked = (v: string) => v.includes("*") || v.includes("•");

  return (
    <section className="rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h2 className="text-sm font-medium">Contact</h2>
        {can("participants:reveal") && (isMasked(email) || isMasked(phone)) && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => (masked.isRevealed ? masked.mask() : masked.reveal())}
            disabled={masked.loading}
          >
            {masked.isRevealed ? (
              <>
                <EyeOff /> Hide
              </>
            ) : (
              <>
                <Eye /> Reveal
              </>
            )}
          </Button>
        )}
      </div>
      <div className="grid gap-3 px-3 py-3 sm:grid-cols-2">
        <div className="flex items-center gap-2 text-sm">
          <Mail className="size-4 text-muted-foreground" />
          <span className="truncate">{masked.email}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Phone className="size-4 text-muted-foreground" />
          <span className="truncate">{masked.phone}</span>
        </div>
      </div>
      {masked.error && (
        <p role="alert" className="px-3 pb-2 text-xs text-destructive">
          {masked.error}
        </p>
      )}
    </section>
  );
}
