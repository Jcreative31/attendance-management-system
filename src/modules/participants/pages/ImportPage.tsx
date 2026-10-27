import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/PageHeader";
import { useQuery } from "@/hooks/useQuery";
import { cancelImportBatch, importFile, listPrograms } from "../api";
import { ChooseProgramStep } from "../components/import/ChooseProgramStep";
import { CommitStep } from "../components/import/CommitStep";
import { MapStep } from "../components/import/MapStep";
import { PreviewStep } from "../components/import/PreviewStep";
import { UploadStep } from "../components/import/UploadStep";
import { useImportCommit } from "../hooks/useImportCommit";
import { loadSavedMapping, saveMapping } from "../mapping";
import { errorMessage } from "../utils";
import type { ColumnMapping, DuplicateStrategy, ImportBatch } from "../types";

type Step = "program" | "upload" | "map" | "preview" | "commit";

const STEPS: Array<{ id: Step; label: string }> = [
  { id: "program", label: "1 Program" },
  { id: "upload", label: "2 Upload" },
  { id: "map", label: "3 Map" },
  { id: "preview", label: "4 Preview" },
  { id: "commit", label: "5 Commit" },
];

/**
 * Application Form import wizard. The server owns parsing, validation and
 * the commit (docs/import-api.md); this page only collects the program,
 * the file and the column mapping, then drives the chunked commit.
 */
export function ImportPage() {
  const navigate = useNavigate();
  const { data: programs, loading } = useQuery(() => listPrograms({ page_size: 100 }), []);
  const commit = useImportCommit();

  const [step, setStep] = useState<Step>("program");
  const [programId, setProgramId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [batch, setBatch] = useState<ImportBatch | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [strategy, setStrategy] = useState<DuplicateStrategy>("skip");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const program = programs?.items.find((p) => p.id === programId) ?? null;

  /** Uploads (or re-reads) the file with a mapping; discards any staged batch. */
  const upload = async (picked: File, withMapping?: ColumnMapping) => {
    setUploading(true);
    setUploadError(null);
    try {
      if (batch) {
        await cancelImportBatch(batch.id).catch(() => undefined); // best effort
        setBatch(null);
      }
      const initial = withMapping ?? loadSavedMapping(programId) ?? undefined;
      const result = await importFile(programId, picked, initial);
      saveMapping(programId, result.batch.mapping);
      setFile(picked);
      setBatch(result.batch);
      setHeaders(result.headers);
      setMapping(result.batch.mapping);
      setStep("map");
    } catch (e) {
      setUploadError(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const discardBatch = async () => {
    if (!batch) return;
    setCancelling(true);
    const ok = await commit.cancel(batch.id);
    setCancelling(false);
    if (ok) {
      setBatch(null);
      setStep("program");
    } else {
      toast.error("Could not discard the batch — try again.");
    }
  };

  const startCommit = () => {
    if (!batch) return;
    setStep("commit");
    void commit.commit(batch.id, { duplicate_strategy: strategy, mapping });
  };

  const reset = () => {
    commit.reset();
    setStep("program");
    setProgramId("");
    setFile(null);
    setHeaders([]);
    setBatch(null);
    setMapping({});
    setStrategy("skip");
    setUploadError(null);
  };

  return (
    <div className="flex flex-col gap-3">
      <PageHeader
        icon={FileSpreadsheet}
        title="Import application form"
        description="Upload the MYC 2026 Application Form export (CSV or XLSX), check the validation preview and commit it into a program."
        breadcrumbs={[{ label: "Participants", to: "/participants" }, { label: "Import" }]}
      />

      <nav aria-label="Import steps" className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
        {STEPS.map((s, i) => (
          <span key={s.id} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden>›</span>}
            <span className={s.id === step ? "font-medium text-foreground" : ""}>{s.label}</span>
          </span>
        ))}
      </nav>

      {step === "program" && (
        <ChooseProgramStep
          programs={programs?.items ?? []}
          loading={loading}
          selectedId={programId}
          onSelect={setProgramId}
          onContinue={() => setStep("upload")}
        />
      )}

      {step === "upload" && (
        <UploadStep
          programName={program?.name ?? ""}
          uploading={uploading}
          error={uploadError}
          onFile={(picked) => void upload(picked)}
          onBack={() => setStep("program")}
        />
      )}

      {step === "map" && batch && (
        <MapStep
          fileName={batch.file_name}
          headers={headers}
          mapping={mapping}
          onChange={setMapping}
          onApply={() => file && void upload(file, mapping)}
          applying={uploading}
          applyError={uploadError}
          onContinue={() => {
            saveMapping(programId, mapping);
            setStep("preview");
          }}
          onBack={() => setStep("upload")}
        />
      )}

      {step === "preview" && batch && (
        <PreviewStep
          batch={batch}
          strategy={strategy}
          onStrategyChange={setStrategy}
          onCommit={startCommit}
          onCancelBatch={() => void discardBatch()}
          onBack={() => setStep("map")}
          cancelling={cancelling}
        />
      )}

      {step === "commit" && (
        <CommitStep
          batch={commit.batch ?? batch}
          running={commit.running}
          result={commit.result}
          error={commit.error}
          onRetry={() => batch && void commit.commit(batch.id, { duplicate_strategy: strategy, mapping })}
          onFinish={() => navigate("/participants")}
          onImportAnother={reset}
        />
      )}
    </div>
  );
}
