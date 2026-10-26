import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { NotebookPen, ScanLine, Smartphone, UserCheck } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { Paginated } from "@/types/api";
import type { AttendanceRecord } from "@/types/domain";
import { listAttendance, listSessions } from "../api";
import type { MethodFilter } from "../types";
import { CorrectDialog } from "../components/CorrectDialog";
import { HistorySheet } from "../components/HistorySheet";
import { LateBadge, MethodBadge } from "../components/badges";

const ALL = "all";

/**
 * Attendance records: server-paginated list with program/session/method
 * filters, audited corrections and per-participant history.
 */
export function AttendancePage() {
  const { can } = usePermission();
  const [programId, setProgramId] = useState<string>(ALL);
  const [sessionId, setSessionId] = useState<string>(ALL);
  const [method, setMethod] = useState<MethodFilter>("all");
  const [correcting, setCorrecting] = useState<AttendanceRecord | null>(null);
  const [history, setHistory] = useState<AttendanceRecord | null>(null);
  /** Bumped after a correction to force a refetch of the current page. */
  const [revision, setRevision] = useState(0);

  // Filter pickers: all sessions carry program_id/program_name, so one query
  // feeds both the program and the dependent session select.
  const sessionsQuery = useQuery(() => listSessions({ page: 1, pageSize: 100 }), []);
  const sessions = useMemo(() => sessionsQuery.data?.items ?? [], [sessionsQuery.data]);

  const programOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of sessions) if (!seen.has(s.program_id)) seen.set(s.program_id, s.program_name);
    return [...seen.entries()].map(([id, name]) => ({ id, name }));
  }, [sessions]);

  const sessionOptions = useMemo(
    () => sessions.filter((s) => programId === ALL || s.program_id === programId),
    [sessions, programId]
  );

  const fetchPage = useCallback(
    ({ page, page_size, search }: { page: number; page_size: number; search?: string }): Promise<Paginated<AttendanceRecord>> =>
      listAttendance({
        page,
        page_size,
        search,
        programId: programId === ALL ? undefined : programId,
        sessionId: sessionId === ALL ? undefined : sessionId,
        method: method === "all" ? undefined : method,
      }),
    [programId, sessionId, method]
  );

  const columns: DataTableColumn<AttendanceRecord>[] = [
    {
      key: "participant",
      header: "Participant",
      cell: (r) => (
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-medium">{r.participant_name}</span>
          <span className="text-xs text-muted-foreground">{r.participant_code}</span>
        </div>
      ),
    },
    {
      key: "session",
      header: "Session",
      cell: (r) => <span className="line-clamp-1">{r.session_title}</span>,
    },
    {
      key: "scanned_at",
      header: "Scanned at",
      cell: (r) => <span className="whitespace-nowrap text-xs">{new Date(r.scanned_at).toLocaleString()}</span>,
    },
    {
      key: "method",
      header: "Method",
      cell: (r) => <MethodBadge method={r.method} />,
    },
    {
      key: "late",
      header: "Late",
      cell: (r) => <LateBadge late={r.late} />,
    },
    {
      key: "recorded_by",
      header: "Recorded by",
      cell: (r) => <span className="text-xs text-muted-foreground">{r.recorded_by ?? "—"}</span>,
    },
    {
      key: "actions",
      header: "",
      className: "w-0",
      cell: (r) => (
        <div className="flex justify-end gap-1">
          {can("attendance:correct") && (
            <Button
              variant="outline"
              size="xs"
              onClick={(e) => {
                e.stopPropagation();
                setCorrecting(r);
              }}
            >
              <NotebookPen /> Correct
            </Button>
          )}
          <Button
            variant="ghost"
            size="xs"
            onClick={(e) => {
              e.stopPropagation();
              setHistory(r);
            }}
          >
            History
          </Button>
        </div>
      ),
    },
  ];

  const filters = (
    <div className="flex flex-wrap items-center gap-2">
      <Select
        value={programId}
        onValueChange={(v) => {
          setProgramId(v);
          setSessionId(ALL); // session options depend on the program
        }}
      >
        <SelectTrigger size="sm" className="h-8 w-52" aria-label="Filter by program">
          <SelectValue placeholder="All programs" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All programs</SelectItem>
          {programOptions.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={sessionId} onValueChange={setSessionId}>
        <SelectTrigger size="sm" className="h-8 w-56" aria-label="Filter by session">
          <SelectValue placeholder="All sessions" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>All sessions</SelectItem>
          {sessionOptions.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.title}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Tabs value={method} onValueChange={(v) => setMethod(v as MethodFilter)}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="qr">QR</TabsTrigger>
          <TabsTrigger value="staff_scan">Staff scan</TabsTrigger>
          <TabsTrigger value="manual">Manual</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        icon={ScanLine}
        title="Attendance"
        description="Every scan and manual correction across your programs."
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link to="/scan">
                <Smartphone /> Scan (phone)
              </Link>
            </Button>
            {can("attendance:staff-scan") && (
              <Button size="sm" asChild>
                <Link to="/attendance/staff-scan">
                  <UserCheck /> Staff scan
                </Link>
              </Button>
            )}
          </>
        }
      />

      <DataTable<AttendanceRecord>
        columns={columns}
        fetchPage={fetchPage}
        filterKey={`${programId}|${sessionId}|${method}|${revision}`}
        searchPlaceholder="Search name or code…"
        toolbar={filters}
        emptyMessage="No attendance records match these filters."
        rowKey={(r) => r.id}
      />

      {correcting && (
        <CorrectDialog
          key={correcting.id}
          record={correcting}
          open
          onOpenChange={(open) => {
            if (!open) setCorrecting(null);
          }}
          onDone={() => setRevision((v) => v + 1)}
        />
      )}
      <HistorySheet
        record={history}
        onOpenChange={(open) => {
          if (!open) setHistory(null);
        }}
      />
    </div>
  );
}
