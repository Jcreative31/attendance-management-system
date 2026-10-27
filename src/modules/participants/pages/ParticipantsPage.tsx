import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { Participant } from "@/types/domain";
import { listParticipants, listPrograms } from "../api";
import {
  MUNICIPALITIES_BY_PROVINCE,
  PROVINCES,
  REPRESENTATION_HINTS,
} from "../constants";
import { ParticipantFormDialog } from "../components/ParticipantFormDialog";

/** Sentinels for "no filter" (Select item values must be non-empty). */
const ALL = "__all__";

const ALL_MUNICIPALITIES = Array.from(new Set(Object.values(MUNICIPALITIES_BY_PROVINCE).flat())).sort();

const ENROLLED_STYLE = "bg-success/10 text-success border-success/20 px-1.5 py-0 text-[11px]";

export function ParticipantsPage() {
  const navigate = useNavigate();
  const { can } = usePermission();

  const { data: programs, loading: programsLoading } = useQuery(() => listPrograms({ page_size: 100 }), []);

  const [programId, setProgramId] = useState(ALL);
  const [province, setProvince] = useState(ALL);
  const [municipality, setMunicipality] = useState(ALL);
  const [representation, setRepresentation] = useState(ALL);
  const [organization, setOrganization] = useState("");
  // Bumped after mutations so the server-paginated table refetches.
  const [refreshKey, setRefreshKey] = useState(0);
  const [creating, setCreating] = useState(false);

  const refresh = () => setRefreshKey((k) => k + 1);

  const municipalityOptions = province === ALL ? ALL_MUNICIPALITIES : (MUNICIPALITIES_BY_PROVINCE[province] ?? []);

  const columns: DataTableColumn<Participant>[] = [
    {
      key: "code",
      header: "Code",
      className: "w-24",
      cell: (p) => <span className="font-mono text-xs">{p.participant_code}</span>,
    },
    {
      key: "name",
      header: "Full name",
      cell: (p) => <span className="truncate font-medium">{p.full_name}</span>,
    },
    {
      key: "representation",
      header: "Representation",
      cell: (p) => <span className="text-xs">{p.representation || "—"}</span>,
    },
    {
      key: "province",
      header: "Province",
      cell: (p) => <span className="text-xs">{p.province || "—"}</span>,
    },
    {
      key: "municipality",
      header: "Municipality",
      cell: (p) => <span className="text-xs">{p.municipality || "—"}</span>,
    },
    {
      key: "organization",
      header: "Organization",
      cell: (p) => <span className="text-xs">{p.organization || "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (p) =>
        p.program_ids.length > 0 ? (
          <Badge variant="outline" className={ENROLLED_STYLE}>
            Enrolled
          </Badge>
        ) : (
          <Badge variant="outline" className="px-1.5 py-0 text-[11px]">
            Not enrolled
          </Badge>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Participants"
        icon={Users}
        description="Intake list for your programs — imported or added manually. Contact details stay masked unless you may reveal them."
        actions={
          <div className="flex items-center gap-2">
            {can("participants:import") && (
              <Button variant="outline" size="sm" onClick={() => navigate("/participants/import")}>
                <Upload /> Import form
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
        <div className="flex flex-wrap items-center gap-2">
          <Select value={programId} onValueChange={setProgramId}>
            <SelectTrigger className="h-8 w-52" aria-label="Filter by program">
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

          <Select
            value={province}
            onValueChange={(v) => {
              setProvince(v);
              setMunicipality(ALL); // municipality options depend on the province
            }}
          >
            <SelectTrigger className="h-8 w-44" aria-label="Filter by province">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All provinces</SelectItem>
              {PROVINCES.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={municipality} onValueChange={setMunicipality}>
            <SelectTrigger className="h-8 w-48" aria-label="Filter by municipality">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All municipalities</SelectItem>
              {municipalityOptions.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={representation} onValueChange={setRepresentation}>
            <SelectTrigger className="h-8 w-48" aria-label="Filter by representation">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All representations</SelectItem>
              {REPRESENTATION_HINTS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Input
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="Organization (exact match)"
            className="h-8 w-56 text-sm"
            aria-label="Filter by organization"
          />
        </div>
      )}

      <DataTable<Participant>
        columns={columns}
        fetchPage={({ page, page_size, search }) =>
          listParticipants({
            page,
            page_size,
            search,
            programId: programId === ALL ? undefined : programId,
            province: province === ALL ? undefined : province,
            municipality: municipality === ALL ? undefined : municipality,
            representation: representation === ALL ? undefined : representation,
            organization: organization.trim() || undefined,
          })
        }
        filterKey={`${programId}:${province}:${municipality}:${representation}:${organization}:${refreshKey}`}
        rowKey={(p) => p.id}
        searchPlaceholder="Search name, email or code…"
        emptyMessage="No participants found."
        onRowClick={(p) => navigate(`/participants/${p.id}`)}
      />

      <ParticipantFormDialog open={creating} onOpenChange={setCreating} onSaved={refresh} />
    </div>
  );
}
