import { useState } from "react";
import { ScrollText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { useDebounce } from "@/hooks/useDebounce";
import type { AuditEvent } from "@/types/domain";
import { AuditEventDialog } from "../components/AuditEventDialog";
import { listAuditEvents } from "../api";
import { AUDIT_ACTION_OPTIONS, type AuditActionFilter } from "../types";
import { formatDateTime } from "../utils";

/** Read-only page: no create/edit actions, the API writes the authoritative record. */
export function AuditLogsPage() {
  const [actor, setActor] = useState("");
  const debouncedActor = useDebounce(actor, 300);
  const [action, setAction] = useState<AuditActionFilter>("all");
  const [selected, setSelected] = useState<AuditEvent | null>(null);

  const columns: DataTableColumn<AuditEvent>[] = [
    {
      key: "at",
      header: "Time",
      cell: (e) => <span className="whitespace-nowrap text-xs">{formatDateTime(e.at)}</span>,
    },
    { key: "actor", header: "Actor", cell: (e) => e.actor },
    {
      key: "action",
      header: "Action",
      cell: (e) => <Badge variant="secondary">{e.action}</Badge>,
    },
    {
      key: "resource",
      header: "Resource",
      cell: (e) => (
        <div className="flex min-w-0 flex-col">
          <span className="truncate">{e.resource}</span>
          {e.resource_id && (
            <span className="truncate font-mono text-xs text-muted-foreground">{e.resource_id}</span>
          )}
        </div>
      ),
    },
    {
      key: "detail",
      header: "Detail",
      cell: (e) => (
        <span
          className="block max-w-64 truncate text-xs text-muted-foreground"
          title={e.detail ?? undefined}
        >
          {e.detail ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Audit logs"
        icon={ScrollText}
        description="Read-only trail of sensitive actions, exports and settings changes."
      />

      <DataTable<AuditEvent>
        columns={columns}
        fetchPage={({ page, page_size, search }) =>
          listAuditEvents({
            page,
            page_size,
            search,
            actor: debouncedActor || undefined,
            action,
          })
        }
        filterKey={`${debouncedActor}:${action}`}
        rowKey={(e) => e.id}
        searchPlaceholder="Search audit logs…"
        emptyMessage="No audit events found."
        onRowClick={(e) => setSelected(e)}
        toolbar={
          <div className="flex items-center gap-2">
            <Input
              value={actor}
              onChange={(e) => setActor(e.target.value)}
              placeholder="Filter by actor…"
              aria-label="Filter by actor"
              className="h-8 w-44 max-w-full text-sm"
            />
            <Select value={action} onValueChange={(v) => setAction(v as AuditActionFilter)}>
              <SelectTrigger aria-label="Filter by action" className="h-8 w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {AUDIT_ACTION_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        }
      />

      <AuditEventDialog
        open={selected !== null}
        onOpenChange={(o) => {
          if (!o) setSelected(null);
        }}
        event={selected}
      />
    </div>
  );
}
