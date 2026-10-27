import { useState } from "react";
import { useParams } from "react-router-dom";
import { Cake, Eye, EyeOff, Globe, Mail, MapPin, Phone, Pencil, User, Users } from "lucide-react";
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
import { useMaskedValue, type MaskedContact } from "@/hooks/useMaskedValue";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { AttendanceRecord, ParticipantDetail } from "@/types/domain";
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

      <ContactSection
        participantId={participant.id}
        masked={{
          email: participant.email,
          phone: participant.phone,
          birthday: participant.birthday,
          facebook_url: participant.facebook_url,
        }}
      />

      <DetailsSection participant={participant} />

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

function DetailItem({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm">{value || "—"}</span>
    </div>
  );
}

/** Non-sensitive intake profile (import source kept for traceability). */
function DetailsSection({ participant }: { participant: ParticipantDetail }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="flex items-center gap-1.5 text-sm font-medium">
        <MapPin className="size-4 text-primary" /> Profile
      </h2>
      <div className="grid gap-3 rounded-lg border bg-card px-3 py-3 sm:grid-cols-2 lg:grid-cols-3">
        <DetailItem label="Region" value={participant.region} />
        <DetailItem label="Province" value={participant.province} />
        <DetailItem label="Municipality / City" value={participant.municipality} />
        <DetailItem label="Gender" value={participant.gender} />
        <DetailItem label="Representation" value={participant.representation} />
        <DetailItem label="Position" value={participant.position} />
        <DetailItem label="Affiliations" value={participant.affiliations} />
        <DetailItem
          label="Source"
          value={
            participant.source === "google_form"
              ? `Application form${participant.source_timestamp ? ` · submitted ${participant.source_timestamp}` : ""}`
              : "Added manually"
          }
        />
      </div>
    </section>
  );
}

function ContactSection({
  participantId,
  masked,
}: {
  participantId: string;
  masked: MaskedContact;
}) {
  const { can } = usePermission();
  const values = useMaskedValue(participantId, masked);

  // A masked value contains a run of asterisks — used only to hint "reveal".
  const isMasked = (v: string) => v.includes("*") || v.includes("•");
  const anythingMasked = Object.values(masked).some(isMasked);

  return (
    <section className="rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h2 className="text-sm font-medium">Contact &amp; private details</h2>
        {can("participants:reveal") && anythingMasked && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => (values.isRevealed ? values.mask() : values.reveal())}
            disabled={values.loading}
          >
            {values.isRevealed ? (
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
          <span className="truncate">{values.email}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Phone className="size-4 text-muted-foreground" />
          <span className="truncate">{values.phone}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Cake className="size-4 text-muted-foreground" />
          <span className="truncate">{values.birthday || "—"}</span>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Globe className="size-4 text-muted-foreground" />
          <span className="truncate">{values.facebook_url || "—"}</span>
        </div>
      </div>
      {values.error && (
        <p role="alert" className="px-3 pb-2 text-xs text-destructive">
          {values.error}
        </p>
      )}
    </section>
  );
}
