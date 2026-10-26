import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mail, Phone, Upload, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { Participant } from "@/types/domain";
import { listParticipants, listPrograms } from "../api";
import { ImportDialog } from "../components/ImportDialog";
import { ParticipantFormDialog } from "../components/ParticipantFormDialog";
import { formatDate } from "../utils";

/** Sentinel for "no program filter" (Select item values must be non-empty). */
const ALL = "__all__";

export function ParticipantsPage() {
  const navigate = useNavigate();
  const { can } = usePermission();

  const { data: programs, loading: programsLoading } = useQuery(() => listPrograms({ page_size: 100 }), []);

  const [programId, setProgramId] = useState<string>(ALL);
  // Bumped after mutations so the server-paginated table refetches.
  const [refreshKey, setRefreshKey] = useState(0);
  const [importing, setImporting] = useState(false);
  const [creating, setCreating] = useState(false);

  const refresh = () => setRefreshKey((k) => k + 1);

  const columns: DataTableColumn<Participant>[] = [
    {
      key: "code",
      header: "Code",
      cell: (p) => <span className="font-mono text-xs">{p.participant_code}</span>,
    },
    {
      key: "name",
      header: "Name",
      cell: (p) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{p.full_name}</span>
          {p.organization && (
            <span className="truncate text-xs text-muted-foreground">{p.organization}</span>
          )}
        </div>
      ),
    },
    {
      key: "email",
      header: "Email",
      cell: (p) => (
        <span className="flex items-center gap-1.5 text-xs whitespace-nowrap">
          <Mail className="size-3 text-muted-foreground" />
          {p.email}
        </span>
      ),
    },
    {
      key: "phone",
      header: "Phone",
      cell: (p) => (
        <span className="flex items-center gap-1.5 text-xs whitespace-nowrap">
          <Phone className="size-3 text-muted-foreground" />
          {p.phone}
        </span>
      ),
    },
    {
      key: "created",
      header: "Added",
      cell: (p) => <span className="text-xs whitespace-nowrap">{formatDate(p.created_at)}</span>,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Participants"
        icon={Users}
        description="People enrolled across your programs. Contact details stay masked unless you may reveal them."
        actions={
          <div className="flex items-center gap-2">
            {can("participants:import") && (
              <Button variant="outline" size="sm" onClick={() => setImporting(true)}>
                <Upload /> Import CSV
              </Button>
            )}
            {can("participants:create") && (
              <Button size="sm" onClick={() => setCreating(true)}>
                <UserPlus /> Add participant
              </Button>
            )}
          </div>
        }
      />

      {programsLoading ? (
        <Skeleton className="h-8 w-56" />
      ) : (
        <div className="flex items-center gap-2">
          <Select value={programId} onValueChange={setProgramId}>
            <SelectTrigger className="h-8 w-56" aria-label="Filter by program">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All programs</SelectItem>
              {(programs?.items ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <DataTable<Participant>
        columns={columns}
        fetchPage={({ page, page_size, search }) =>
          listParticipants({ page, page_size, search, programId: programId === ALL ? undefined : programId })
        }
        filterKey={`${programId}:${refreshKey}`}
        rowKey={(p) => p.id}
        searchPlaceholder="Search participants…"
        emptyMessage="No participants found."
        onRowClick={(p) => navigate(`/participants/${p.id}`)}
      />

      <ImportDialog open={importing} onOpenChange={setImporting} onImported={refresh} />
      <ParticipantFormDialog open={creating} onOpenChange={setCreating} onSaved={refresh} />
    </div>
  );
}
