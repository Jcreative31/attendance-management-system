import { useState } from "react";
import { ArrowLeft, Download, Play, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { downloadImportErrors, listImportRows } from "../../api";
import type { DuplicateStrategy, ImportBatch, ImportRowPreview, ImportRowStatus } from "../../types";

const ALL = "__all__";

const STATUS_LABELS: Record<ImportRowStatus, string> = {
  valid: "Valid",
  duplicate: "Duplicate",
  error: "Error",
};

const STATUS_STYLES: Record<ImportRowStatus, string> = {
  valid: "bg-success/10 text-success border-success/20",
  duplicate: "bg-amber/10 text-amber-900 border-amber/20 dark:text-amber-200",
  error: "bg-destructive/10 text-destructive border-destructive/20",
};

interface PreviewStepProps {
  batch: ImportBatch;
  strategy: DuplicateStrategy;
  onStrategyChange: (strategy: DuplicateStrategy) => void;
  onCommit: () => void;
  onCancelBatch: () => void;
  onBack: () => void;
  cancelling: boolean;
}

function Stat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border bg-card px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-lg font-semibold leading-none ${className ?? ""}`}>{value}</span>
    </div>
  );
}

/** Step 4 — server-validated preview before anything is written. */
export function PreviewStep({
  batch,
  strategy,
  onStrategyChange,
  onCommit,
  onCancelBatch,
  onBack,
  cancelling,
}: PreviewStepProps) {
  const [status, setStatus] = useState<string>(ALL);

  const columns: DataTableColumn<ImportRowPreview>[] = [
    {
      key: "row",
      header: "Row",
      className: "w-16",
      cell: (r) => <span className="font-mono text-xs">{r.row_number}</span>,
    },
    { key: "name", header: "Name", cell: (r) => <span className="text-sm">{r.full_name ?? "—"}</span> },
    { key: "email", header: "Email", cell: (r) => <span className="text-xs">{r.email}</span> },
    {
      key: "province",
      header: "Province",
      cell: (r) => <span className="text-xs">{r.province ?? "—"}</span>,
    },
    {
      key: "municipality",
      header: "Municipality",
      cell: (r) => <span className="text-xs">{r.municipality ?? "—"}</span>,
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (
        <span className="flex flex-col gap-0.5">
          <Badge variant="outline" className={`w-fit px-1.5 py-0 text-[11px] ${STATUS_STYLES[r.status]}`}>
            {STATUS_LABELS[r.status]}
          </Badge>
          {r.message && <span className="text-[11px] text-muted-foreground">{r.message}</span>}
        </span>
      ),
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Preview — {batch.file_name}</h2>
          <span className="text-xs text-muted-foreground">
            Nothing is written until you commit. Rows stay masked unless you may reveal them.
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Rows" value={batch.total_rows} />
          <Stat label="Valid" value={batch.valid_rows} className="text-success" />
          <Stat
            label="Duplicates"
            value={batch.duplicate_rows}
            className="text-amber-700 dark:text-amber-300"
          />
          <Stat label="Errors" value={batch.error_rows} className="text-destructive" />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={strategy}
            onValueChange={(v) => onStrategyChange(v as DuplicateStrategy)}
          >
            <SelectTrigger className="h-8 w-64" aria-label="Duplicate handling">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="skip">Skip duplicates (recommended)</SelectItem>
              <SelectItem value="update">Update existing participants</SelectItem>
            </SelectContent>
          </Select>
          {batch.error_rows > 0 && (
            <Button size="sm" variant="outline" onClick={() => downloadImportErrors(batch.id)}>
              <Download /> Error report
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onCommit} disabled={batch.valid_rows === 0 || cancelling}>
            <Play /> Commit {batch.valid_rows} valid row{batch.valid_rows === 1 ? "" : "s"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onCancelBatch}
            disabled={cancelling}
          >
            <Trash2 /> {cancelling ? "Discarding…" : "Discard batch"}
          </Button>
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft /> Back
          </Button>
        </div>
      </div>

      <DataTable<ImportRowPreview>
        columns={columns}
        searchable={false}
        fetchPage={({ page, page_size }) =>
          listImportRows(batch.id, {
            status: status === ALL ? "all" : (status as "valid" | "duplicate" | "error"),
            page,
            page_size,
          })
        }
        filterKey={`${batch.id}:${status}`}
        toolbar={
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 w-40" aria-label="Filter rows by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All rows</SelectItem>
              <SelectItem value="valid">Valid</SelectItem>
              <SelectItem value="duplicate">Duplicates</SelectItem>
              <SelectItem value="error">Errors</SelectItem>
            </SelectContent>
          </Select>
        }
        rowKey={(r) => String(r.row_number)}
        emptyMessage="No rows in this view."
      />
    </section>
  );
}
