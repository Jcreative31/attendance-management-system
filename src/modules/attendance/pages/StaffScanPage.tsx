import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Search, UserCheck, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/useDebounce";
import { useQuery } from "@/hooks/useQuery";
import { ApiError } from "@/lib/api";
import type { Participant, Session } from "@/types/domain";
import { listOpenSessions, listParticipants, staffScan } from "../api";

/**
 * Mobile-friendly staff check-in: pick an open session, search a participant,
 * record attendance without a QR code. 409 = already recorded.
 */
export function StaffScanPage() {
  const [sessionId, setSessionId] = useState("");
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const sessionsQuery = useQuery(() => listOpenSessions(), []);
  const participantsQuery = useQuery(
    () => listParticipants({ search: debouncedSearch || undefined, page: 1, pageSize: 8 }),
    [debouncedSearch]
  );

  const selectedSession = sessionsQuery.data?.items.find((s) => s.id === sessionId) ?? null;

  async function record() {
    if (!sessionId || !participant) return;
    setSubmitting(true);
    try {
      const rec = await staffScan(sessionId, participant.id);
      toast.success(`Recorded ${rec.participant_name}`);
      setParticipant(null);
      setSearch("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        toast.warning(`${participant.full_name} is already recorded for this session.`);
      } else {
        toast.error(e instanceof Error ? e.message : "Could not record attendance");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-3">
      <PageHeader
        icon={UserCheck}
        title="Staff scan"
        description="Record attendance for a participant without their QR code."
        breadcrumbs={[{ label: "Attendance", to: "/attendance" }, { label: "Staff scan" }]}
      />

      {/* --- Session picker ------------------------------------------------ */}
      <section className="flex flex-col gap-1.5">
        <label className="text-xs font-medium" htmlFor="staff-scan-session">
          Session
        </label>
        {sessionsQuery.loading ? (
          <Skeleton className="h-8 w-full" />
        ) : (
          <Select value={sessionId} onValueChange={setSessionId}>
            <SelectTrigger id="staff-scan-session" size="default" className="h-11 w-full text-base" aria-label="Open session">
              <SelectValue placeholder="Choose an open session…" />
            </SelectTrigger>
            <SelectContent>
              {(sessionsQuery.data?.items ?? []).map((s: Session) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {sessionsQuery.error && <p className="text-xs text-destructive">{sessionsQuery.error}</p>}
        {!sessionsQuery.loading && !sessionsQuery.error && (sessionsQuery.data?.items.length ?? 0) === 0 && (
          <p className="text-xs text-muted-foreground">No open sessions right now.</p>
        )}
        {selectedSession && (
          <p className="text-xs text-muted-foreground">
            {selectedSession.program_name} · {new Date(selectedSession.starts_at).toLocaleString()}
          </p>
        )}
      </section>

      {/* --- Participant search -------------------------------------------- */}
      <section className="flex flex-col gap-1.5">
        <label className="text-xs font-medium" htmlFor="staff-scan-search">
          Participant
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="staff-scan-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or code…"
            className="h-11 pl-8 text-base"
            autoComplete="off"
          />
        </div>

        {participantsQuery.loading && <Skeleton className="h-16 w-full" />}
        {participantsQuery.error && <p className="text-xs text-destructive">{participantsQuery.error}</p>}

        {!participantsQuery.loading && !participantsQuery.error && participant === null && (
          <ul className="divide-y rounded-lg border bg-card">
            {(participantsQuery.data?.items ?? []).map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-muted/50"
                  onClick={() => setParticipant(p)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{p.full_name}</span>
                    <span className="block text-xs text-muted-foreground">{p.participant_code}</span>
                  </span>
                  <UsersRound className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
            {(participantsQuery.data?.items.length ?? 0) === 0 && (
              <li className="px-3 py-2.5 text-sm text-muted-foreground">No participants match.</li>
            )}
          </ul>
        )}

        {participant && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{participant.full_name}</span>
              <span className="block text-xs text-muted-foreground">{participant.participant_code}</span>
            </span>
            <Button variant="ghost" size="xs" onClick={() => setParticipant(null)}>
              Change
            </Button>
          </div>
        )}
      </section>

      {/* --- Action --------------------------------------------------------- */}
      <Button
        size="lg"
        className="h-12 w-full text-base"
        disabled={!sessionId || !participant || submitting}
        onClick={record}
      >
        {submitting ? "Recording…" : "Record attendance"}
      </Button>

      <Link to="/attendance" className="text-center text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="mr-1 inline size-3.5" />
        Back to records
      </Link>
    </div>
  );
}
