import { ArrowLeft, RefreshCw, TableProperties } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FIELD_LABELS, INTAKE_FIELDS, REQUIRED_INTAKE_FIELDS, type IntakeField } from "../../constants";
import type { ColumnMapping } from "../../types";

const EXTRA = "__extra__";
const IGNORE = "ignore";

interface MapStepProps {
  fileName: string;
  headers: string[];
  mapping: ColumnMapping;
  onChange: (mapping: ColumnMapping) => void;
  /** Re-reads the file with the edited mapping so the preview stays accurate. */
  onApply: () => void;
  applying: boolean;
  applyError: string | null;
  onContinue: () => void;
  onBack: () => void;
}

/** Sets (or clears) one column's target. "extra data" means unmapped. */
function withTarget(mapping: ColumnMapping, index: number, value: string): ColumnMapping {
  const next: ColumnMapping = { ...mapping };
  if (value === EXTRA) delete next[index];
  else next[index] = value as IntakeField | "ignore";
  return next;
}

/** Step 3 — confirm/auto-edit the column mapping (auto-matched on upload). */
export function MapStep({
  fileName,
  headers,
  mapping,
  onChange,
  onApply,
  applying,
  applyError,
  onContinue,
  onBack,
}: MapStepProps) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      <h2 className="flex items-center gap-1.5 text-sm font-medium">
        <TableProperties className="size-4 text-primary" /> Match columns — {fileName}
      </h2>
      <p className="text-xs text-muted-foreground">
        The form questions were auto-matched. <span className="font-medium text-foreground">Extra data</span>{" "}
        keeps a column in storage without importing it as a field;{" "}
        <span className="font-medium text-foreground">Ignore</span> drops it. Editing a target re-reads the
        file so the preview matches what you see here.
      </p>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Spreadsheet column</TableHead>
              <TableHead className="w-64">Imports as</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {headers.map((header, index) => (
              <TableRow key={`${header}-${index}`}>
                <TableCell className="text-sm">{header || `Column ${index + 1}`}</TableCell>
                <TableCell>
                  <Select
                    value={mapping[index] ?? EXTRA}
                    onValueChange={(value) => onChange(withTarget(mapping, index, value))}
                  >
                    <SelectTrigger
                      className="h-8 w-56"
                      aria-label={`Target for ${header || `column ${index + 1}`}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={EXTRA}>Extra data</SelectItem>
                      <SelectItem value={IGNORE}>Ignore</SelectItem>
                      {INTAKE_FIELDS.map((field) => (
                        <SelectItem key={field} value={field}>
                          {FIELD_LABELS[field]}
                          {REQUIRED_INTAKE_FIELDS.includes(field) ? " *" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground">* required by validation</p>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onContinue}>
          Continue to preview
        </Button>
        <Button size="sm" variant="outline" onClick={onApply} disabled={applying}>
          <RefreshCw /> {applying ? "Re-reading file…" : "Apply mapping"}
        </Button>
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft /> Back
        </Button>
      </div>
      {applyError && (
        <p role="alert" className="text-xs text-destructive">
          {applyError}
        </p>
      )}
    </section>
  );
}
