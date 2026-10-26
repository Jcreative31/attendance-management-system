import { useMemo, useState } from "react";
import { Award, Ban, Copy, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { usePermission } from "@/hooks/usePermission";
import { useQuery } from "@/hooks/useQuery";
import type { Certificate } from "@/types/domain";
import { issueCertificates, listCertificates, listPrograms, revokeCertificate } from "../api";
import { RevokeDialog } from "../components/RevokeDialog";
import type { CertificateStatusFilter } from "../types";
import { errorMessage, formatIssuedAt } from "../utils";

const STATUS_TABS: ReadonlyArray<{ value: CertificateStatusFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "issued", label: "Issued" },
  { value: "revoked", label: "Revoked" },
];

const ALL_PROGRAMS = "__all__";

/**
 * Certificates list: server-paginated table with program/status filters.
 * Eligibility is decided by the API — this page only triggers issue/revoke.
 */
export function CertificatesPage() {
  const { can } = usePermission();
  const [programId, setProgramId] = useState(ALL_PROGRAMS);
  const [status, setStatus] = useState<CertificateStatusFilter>("all");
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [revoking, setRevoking] = useState<Certificate | null>(null);
  const [issuePending, setIssuePending] = useState(false);
  const [revokePending, setRevokePending] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const programsQuery = useQuery(() => listPrograms({ page: 1, page_size: 100 }), []);
  const programs = useMemo(() => programsQuery.data?.items ?? [], [programsQuery.data]);
  const selectedProgram =
    programId === ALL_PROGRAMS ? undefined : programs.find((p) => p.id === programId);

  const canIssue = can("certificates:issue");
  // Issue only for a selected, closed program — the API rejects open ones anyway.
  const issueReady = !!selectedProgram && selectedProgram.status === "closed" && canIssue;
  const programOpen = !!selectedProgram && selectedProgram.status === "open";

  const bump = () => setRefreshTick((t) => t + 1);

  const fetchPage = (params: { page: number; page_size: number; search?: string }) =>
    listCertificates({
      ...params,
      programId: programId === ALL_PROGRAMS ? undefined : programId,
      status,
    });

  async function runIssue() {
    if (!selectedProgram) return;
    setIssuePending(true);
    try {
      const res = await issueCertificates(selectedProgram.id);
      toast.success(`${res.issued} certificates issued`);
      setConfirmIssue(false);
      bump();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setIssuePending(false);
    }
  }

  async function runRevoke(reason: string) {
    if (!revoking) return;
    setRevokePending(true);
    try {
      await revokeCertificate(revoking.id, reason);
      toast.success("Certificate revoked");
      setRevoking(null);
      bump();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRevokePending(false);
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Verification code copied");
    } catch {
      toast.error("Could not copy the verification code");
    }
  }

  const columns: DataTableColumn<Certificate>[] = [
    {
      key: "participant",
      header: "Participant",
      cell: (c) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{c.participant_name}</span>
          <span className="truncate text-xs text-muted-foreground">{c.participant_code}</span>
        </div>
      ),
    },
    {
      key: "program",
      header: "Program",
      cell: (c) => <span className="text-muted-foreground">{c.program_name}</span>,
    },
    {
      key: "code",
      header: "Verification code",
      cell: (c) => (
        <div className="flex items-center gap-1">
          <code className="font-mono text-xs">{c.verification_code}</code>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Copy code ${c.verification_code}`}
            onClick={() => copyCode(c.verification_code)}
          >
            <Copy />
          </Button>
        </div>
      ),
    },
    {
      key: "issued_at",
      header: "Issued",
      cell: (c) =>
        c.issued_at ? (
          <span className="whitespace-nowrap tabular-nums">{formatIssuedAt(c.issued_at)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      cell: (c) => (
        <Badge
          variant="outline"
          className={
            c.status === "issued"
              ? "bg-success/10 text-success border-success/20"
              : "bg-muted text-muted-foreground border-border"
          }
        >
          {c.status === "issued" ? "Issued" : "Revoked"}
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-0 text-right",
      cell: (c) =>
        can("certificates:revoke") && c.status === "issued" ? (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Revoke certificate for ${c.participant_name}`}
              onClick={() => setRevoking(c)}
            >
              <Ban />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Certificates"
        icon={Award}
        description="Issued after a program closes; each verification code resolves on the public verify page."
        actions={
          issueReady ? (
            <Button size="sm" onClick={() => setConfirmIssue(true)}>
              <Award /> Issue certificates
            </Button>
          ) : undefined
        }
      />

      {programOpen && (
        <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>Certificates are issued after the program is closed.</span>
        </div>
      )}

      <DataTable<Certificate>
        columns={columns}
        fetchPage={fetchPage}
        filterKey={`${programId}:${status}:${refreshTick}`}
        searchPlaceholder="Search certificates…"
        emptyMessage="No certificates match the current filters."
        rowKey={(c) => c.id}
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
            <Tabs value={status} onValueChange={(v) => setStatus(v as CertificateStatusFilter)}>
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

      <ConfirmDialog
        open={confirmIssue}
        onOpenChange={setConfirmIssue}
        title="Issue certificates?"
        description={`Issues a certificate to every eligible participant${selectedProgram ? ` of “${selectedProgram.name}”` : ""}. Issuance is final and audited.`}
        confirmLabel="Issue certificates"
        loading={issuePending}
        onConfirm={runIssue}
      />

      <RevokeDialog
        open={revoking !== null}
        onOpenChange={(o) => {
          if (!o) setRevoking(null);
        }}
        participantName={revoking?.participant_name ?? ""}
        loading={revokePending}
        onConfirm={runRevoke}
      />
    </div>
  );
}
