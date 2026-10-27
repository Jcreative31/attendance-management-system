import { ArrowLeft, ShieldAlert, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

interface UploadStepProps {
  programName: string;
  uploading: boolean;
  error: string | null;
  onFile: (file: File) => void;
  onBack: () => void;
}

/** Step 2 — pick the Google Sheets export. Parsing happens on the server. */
export function UploadStep({ programName, uploading, error, onFile, onBack }: UploadStepProps) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-card p-3">
      <h2 className="flex items-center gap-1.5 text-sm font-medium">
        <Upload className="size-4 text-primary" /> Upload the application form export
      </h2>
      <p className="text-xs text-muted-foreground">
        Into <span className="font-medium text-foreground">{programName}</span> · CSV or XLSX from Google
        Sheets (File → Download → .csv / .xlsx) · max 10 MB. Nothing is written until you commit.
      </p>
      <p className="flex items-start gap-2 rounded-md border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
        <span>
          This file contains personal data (RA 10173 — Data Privacy Act). Import only the fields the program
          needs; rows are validated before anything is saved, and an uncommitted upload is discarded when you
          leave.
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id="import-file"
          type="file"
          accept=".csv,.txt,.xlsx,text/csv"
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            // Reset so re-picking the same file fires change again.
            e.target.value = "";
            if (picked) onFile(picked);
          }}
        />
        <Button asChild size="sm" variant="outline" disabled={uploading}>
          <label htmlFor="import-file" className="cursor-pointer">
            <Upload /> {uploading ? "Reading file…" : "Choose file"}
          </label>
        </Button>
        <Button variant="ghost" size="sm" onClick={onBack} disabled={uploading}>
          <ArrowLeft /> Back
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
