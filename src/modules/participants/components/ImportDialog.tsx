import { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardList, FileText, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@/hooks/useQuery";
import type { JobStatus } from "@/types/domain";
import { getImportJob, importParticipants, listPrograms } from "../api";
import { countValidRows, errorMessage, parseCsv } from "../utils";
import type { ImportRow } from "../types";

const POLL_INTERVAL_MS = 500;
const POLL_TIMEOUT_MS = 20_000;

const SAMPLE_CSV = "full_name,email,phone,organization\nAyaan Rahman,ayaan@example.com,+880170000000,MYC";

type Phase = "idle" | "submitting" | "running" | "done";

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called when the job finishes so the caller can refresh its list. */
  onImported: () => void;
}

export function ImportDialog({ open, onOpenChange, onImported }: ImportDialogProps) {
  const { data: programs, loading: programsLoading } = useQuery(
    () => listPrograms({ page_size: 100 }),
    [open]
  );

  const [programId, setProgramId] = useState("");
  const [tab, setTab] = useState<"paste" | "file">("paste");
  const [pasted, setPasted] = useState("");
  const [fileRows, setFileRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("idle");
  const [job, setJob] = useState<JobStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stoppedRef = useRef(false);

  const rows: ImportRow[] = tab === "paste" ? (pasted ? parseCsv(pasted) : []) : (fileRows ?? []);

  const clearPoll = () => {
    if (pollRef.current) {
      clearTimeout(pollRef.current);
      pollRef.current = null;
    }
  };

  const stop = useCallback(() => {
    stoppedRef.current = true;
    clearPoll();
  }, []);

  // Reset all transient state each time the dialog opens.
  useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    stoppedRef.current = false;
    setProgramId("");
    setTab("paste");
    setPasted("");
    setFileRows(null);
    setFileName(null);
    setPhase("idle");
    setJob(null);
    setError(null);
  }, [open, stop]);

  // Clear the timer on unmount.
  useEffect(() => () => clearPoll(), []);

  const poll = useCallback(
    (jobId: string, startedAt: number) => {
      const tick = async () => {
        if (stoppedRef.current) return;
        try {
          const status = await getImportJob(jobId);
          if (stoppedRef.current) return;
          setJob(status);
          if (status.status === "completed" || status.status === "failed") {
            setPhase("done");
            if (status.status === "completed") {
              const ok = status.total - status.errors.length;
              toast.success(ok > 0 ? `Imported ${ok} participant${ok === 1 ? "" : "s"}` : "Import finished");
              onImported();
            } else {
              setError("The import job failed.");
            }
            return;
          }
          if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
            setError("Import is taking too long. Refresh and try again.");
            setPhase("done");
            return;
          }
          pollRef.current = setTimeout(tick, POLL_INTERVAL_MS);
        } catch (e) {
          if (stoppedRef.current) return;
          setError(errorMessage(e));
          setPhase("done");
        }
      };
      pollRef.current = setTimeout(tick, POLL_INTERVAL_MS);
    },
    [onImported]
  );

  const onFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setFileRows(parseCsv(String(reader.result ?? "")));
      setFileName(file.name);
    };
    reader.onerror = () => setError("Could not read that file.");
    reader.readAsText(file);
  };

  const canSubmit = programId !== "" && rows.length > 0 && (phase === "idle" || phase === "done");

  const start = async () => {
    if (!canSubmit) return;
    setPhase("submitting");
    setError(null);
    setJob(null);
    try {
      const res = await importParticipants({ program_id: programId, rows });
      setPhase("running");
      poll(res.job_id, Date.now());
    } catch (e) {
      setError(errorMessage(e));
      setPhase("done");
    }
  };

  const validCount = countValidRows(rows);
  const running = phase === "submitting" || phase === "running";
  const done = phase === "done" && job;
  const progressValue = job && job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) stop();
        onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-base">Import participants from CSV</DialogTitle>
          <DialogDescription className="text-xs">
            Paste or upload a CSV with the header{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[11px]">
              full_name,email,phone,organization
            </code>
            . Everyone is enrolled into the selected program.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Enroll into program</Label>
            {programsLoading ? (
              <Skeleton className="h-8 w-full" />
            ) : (
              <Select value={programId} onValueChange={setProgramId}>
                <SelectTrigger className="h-8 w-full" aria-label="Enroll into program">
                  <SelectValue placeholder="Choose a program…" />
                </SelectTrigger>
                <SelectContent>
                  {(programs?.items ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <Tabs value={tab} onValueChange={(v) => setTab(v as "paste" | "file")}>
            <TabsList>
              <TabsTrigger value="paste">
                <ClipboardList /> Paste CSV
              </TabsTrigger>
              <TabsTrigger value="file">
                <FileText /> Upload .csv
              </TabsTrigger>
            </TabsList>
            <TabsContent value="paste" className="mt-3">
              <Textarea
                aria-label="CSV data"
                rows={6}
                placeholder={SAMPLE_CSV}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                className="font-mono text-xs"
              />
            </TabsContent>
            <TabsContent value="file" className="mt-3">
              <input
                type="file"
                accept=".csv,text/csv"
                aria-label="Choose CSV file"
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:bg-background file:px-2 file:py-1 file:text-xs"
                onChange={(e) => onFile(e.target.files?.[0])}
              />
              {fileName && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {fileName} — {fileRows?.length ?? 0} row{(fileRows?.length ?? 0) === 1 ? "" : "s"} parsed
                </p>
              )}
            </TabsContent>
          </Tabs>

          {rows.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {rows.length} row{rows.length === 1 ? "" : "s"} parsed · {validCount} look valid (the server
              validates each row).
            </p>
          )}

          {running && (
            <div className="flex flex-col gap-1.5">
              <Progress value={progressValue} aria-label="Import progress" />
              <p className="text-xs text-muted-foreground">
                {job ? `Processing ${job.processed} / ${job.total}…` : "Starting import…"}
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          {done && (
            <div className="flex flex-col gap-2">
              <p className="text-xs">
                Imported {Math.max(0, (job?.total ?? 0) - (job?.errors.length ?? 0))} of {job?.total ?? 0} row
                {(job?.total ?? 0) === 1 ? "" : "s"}.
              </p>
              {(job?.errors.length ?? 0) > 0 && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5">
                  <div className="flex items-center gap-1.5 border-b border-destructive/20 px-2 py-1.5 text-xs font-medium text-destructive">
                    <TriangleAlert className="size-3.5" />
                    {job?.errors.length} row{(job?.errors.length ?? 0) === 1 ? "" : "s"} could not be imported
                  </div>
                  <ul className="max-h-40 divide-y divide-destructive/10 overflow-y-auto">
                    {job?.errors.map((err) => (
                      <li key={`${err.row}-${err.message}`} className="flex gap-2 px-2 py-1 text-xs">
                        <span className="w-12 shrink-0 text-muted-foreground">Row {err.row}</span>
                        <span className="text-destructive">{err.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={running}
          >
            {done ? "Close" : "Cancel"}
          </Button>
          {!done && (
            <Button type="button" size="sm" onClick={start} disabled={!canSubmit || running}>
              {running ? "Importing…" : "Import"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
