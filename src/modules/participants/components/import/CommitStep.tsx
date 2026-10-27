import { CheckCircle2, FileSpreadsheet, RotateCcw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { ImportBatch, ImportCommitResult } from "../../types";

interface CommitStepProps {
  /** Live batch (updates per chunk) — falls back to the staged one. */
  batch: ImportBatch | null;
  running: boolean;
  result: ImportCommitResult | null;
  error: string | null;
  onRetry: () => void;
  onFinish: () => void;
  onImportAnother: () => void;
}

function Stat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border bg-card px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-lg font-semibold leading-none ${className ?? ""}`}>{value}</span>
    </div>
  );
}

/**
 * Step 5 — the chunked commit runs server-side; this shows live progress
 * (from the server's committed_rows) and the final counts.
 */
export function CommitStep({ batch, running, result, error, onRetry, onFinish, onImportAnother }: CommitStepProps) {
  if (running) {
    const total = batch?.total_rows ?? 0;
    const done = batch?.committed_rows ?? 0;
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;
    return (
      <section className="flex flex-col gap-3 rounded-lg border bg-card p-3" aria-live="polite">
        <h2 className="flex items-center gap-1.5 text-sm font-medium">
          <FileSpreadsheet className="size-4 text-primary" /> Committing {batch?.file_name ?? "import"}…
        </h2>
        <Progress value={percent} className="h-2" aria-label="Import progress" />
        <p className="text-xs text-muted-foreground">
          Writing rows in safe chunks — {done.toLocaleString()} of {total.toLocaleString()} ({percent}%).
          You can leave this page; the import resumes where it stopped.
        </p>
      </section>
    );
  }

  if (error || !result) {
    return (
      <section className="flex flex-col gap-3 rounded-lg border bg-card p-3">
        <h2 className="text-sm font-medium">Import interrupted</h2>
        <p role="alert" className="text-xs text-destructive">
          {error ?? "The import stopped unexpectedly."}
        </p>
        <p className="text-xs text-muted-foreground">
          Rows already written are kept — retrying resumes from the next row and never duplicates
          (identity is the email address).
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onRetry}>
            <RotateCcw /> Resume import
          </Button>
          <Button variant="ghost" size="sm" onClick={onFinish}>
            Go to participants
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-3" aria-live="polite">
      <h2 className="flex items-center gap-1.5 text-sm font-medium">
        <CheckCircle2 className="size-4 text-success" /> Import committed
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Created" value={result.created} className="text-success" />
        <Stat label="Updated" value={result.updated} />
        <Stat
          label="Skipped"
          value={result.skipped}
          className="text-amber-700 dark:text-amber-300"
        />
        <Stat label="Errors" value={result.failed} className="text-destructive" />
      </div>
      <p className="text-xs text-muted-foreground">
        Duplicates were skipped — the email address is the identity, so re-importing the same file never
        doubles anyone. Attendance eligibility is recomputed by the server in the background.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onFinish}>
          <Users /> View participants
        </Button>
        <Button variant="outline" size="sm" onClick={onImportAnother}>
          <FileSpreadsheet /> Import another file
        </Button>
      </div>

      {/* Visual placeholder — no issuance/notification endpoint exists yet. */}
      <div className="flex items-center justify-between gap-3 rounded-md border border-dashed px-3 py-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Send personal codes</span>
          <span className="text-xs text-muted-foreground">
            Not available yet — waiting on a backend issuance/notification endpoint (see docs/import-api.md).
          </span>
        </div>
        <Button size="sm" variant="outline" disabled aria-disabled title="Backend pending">
          Send codes
        </Button>
      </div>
    </section>
  );
}
