/**
 * Public participant scan screen (no app shell, no staff login).
 *
 * NOTE: browsers only expose the camera on secure contexts — this page must
 * be served over HTTPS (localhost is fine for development).
 *
 * Demo-only: identification normally comes from a personal link / login;
 * in this demo we let the scanner pick a participant via POST /demo/identify.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Scanner, type IScannerError } from "@yudiel/react-qr-scanner";
import {
  BadgeCheck,
  CameraOff,
  CircleAlert,
  Keyboard,
  RefreshCw,
  ScanLine,
  TriangleAlert,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useDebounce } from "@/hooks/useDebounce";
import { useQuery } from "@/hooks/useQuery";
import { SCAN_DEDUPE_MS } from "../constants";
import { getDemoParticipant, identifyDemo, listParticipants, scanAttendance } from "../api";
import type { DemoParticipant, RecentScanEntry, ScanOutcome } from "../types";

export function ScanPage() {
  const [identity, setIdentity] = useState<DemoParticipant | null>(null);
  const [identityLoading, setIdentityLoading] = useState(true);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cameraError, setCameraError] = useState<IScannerError | null>(null);
  const [recent, setRecent] = useState<RecentScanEntry[]>([]);
  /** Dedupe: ignore the same token re-read within SCAN_DEDUPE_MS. */
  const lastScanRef = useRef<{ token: string; at: number } | null>(null);
  const recentSeq = useRef(0);

  // Ensure a demo participant is identified before the camera starts.
  useEffect(() => {
    let cancelled = false;
    getDemoParticipant()
      .then((p) => {
        if (!cancelled) setIdentity(p);
      })
      .catch(() => {
        /* stay on the identity picker */
      })
      .finally(() => {
        if (!cancelled) setIdentityLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pushRecent = useCallback((ok: boolean, at: string) => {
    recentSeq.current += 1;
    const entry: RecentScanEntry = { id: `r-${recentSeq.current}`, at, ok };
    setRecent((prev) => [entry, ...prev].slice(0, 5));
  }, []);

  const handleScan = useCallback(
    async (token: string) => {
      if (submitting) return;
      const now = Date.now();
      const last = lastScanRef.current;
      if (last && last.token === token && now - last.at < SCAN_DEDUPE_MS) return;
      lastScanRef.current = { token, at: now };

      setSubmitting(true);
      try {
        const res = await scanAttendance(token);
        setOutcome(
          res.ok
            ? { ok: true, scannedAt: res.scanned_at, late: res.late }
            : {
                ok: false,
                message: res.message,
                warning: res.reason === "already_recorded" || res.reason === "late_not_allowed",
              }
        );
        pushRecent(res.ok, res.ok ? res.scanned_at : new Date().toISOString());
      } catch {
        setOutcome({
          ok: false,
          message: "Could not reach the server. Check your connection and try again.",
          warning: false,
        });
      } finally {
        setSubmitting(false);
      }
    },
    [submitting, pushRecent]
  );

  const cameraFallback = cameraError ? cameraFallbackText(cameraError) : null;

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <ScanLine className="size-5 text-primary" />
        <div className="leading-tight">
          <h1 className="text-lg font-semibold">Scan your QR code</h1>
          {identity && (
            <p className="text-xs text-muted-foreground">
              {identity.full_name} · {identity.participant_code}
            </p>
          )}
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        {/* ---- Demo identity ------------------------------------------------ */}
        {identityLoading && <Skeleton className="h-40 w-full" />}

        {!identityLoading && !identity && <IdentityPicker onIdentified={setIdentity} />}

        {/* ---- Result ------------------------------------------------------- */}
        {!identityLoading && identity && outcome && (
          <OutcomeCard
            outcome={outcome}
            onScanAgain={() => {
              setOutcome(null);
              setCameraError(null);
            }}
          />
        )}

        {/* ---- Camera ------------------------------------------------------- */}
        {!identityLoading && identity && !outcome && !cameraError && (
          <div className="overflow-hidden rounded-xl border bg-black">
            <Scanner
              onScan={(codes) => {
                const token = codes[0]?.rawValue;
                if (token && !submitting) void handleScan(token);
              }}
              onError={setCameraError}
              formats={["qr_code"]}
              constraints={{ facingMode: "environment" }}
              sound
            />
          </div>
        )}

        {/* ---- Camera fallback ---------------------------------------------- */}
        {!identityLoading && identity && !outcome && cameraFallback && (
          <div className="flex flex-col gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4">
            <div className="flex items-center gap-2 text-sm font-medium text-warning">
              <CameraOff className="size-4" /> Camera unavailable
            </div>
            <p className="text-sm text-foreground/80">{cameraFallback}</p>
            <Button variant="outline" className="w-full" size="lg" onClick={() => setCameraError(null)}>
              <RefreshCw /> Try camera again
            </Button>
            <p className="text-xs text-muted-foreground">
              No camera? Ask the front desk to record you with{" "}
              <Link to="/attendance/staff-scan" className="underline hover:text-foreground">
                Staff scan
              </Link>
              .
            </p>
          </div>
        )}

        {!identityLoading && identity && !outcome && !cameraError && !cameraFallback && (
          <p className="text-center text-sm text-muted-foreground">
            Point your camera at the QR code on screen.
          </p>
        )}

        {submitting && <p className="text-center text-sm text-muted-foreground">Recording…</p>}

        {/* ---- Recent (device-local, no tokens stored) ----------------------- */}
        {recent.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <h2 className="text-xs font-medium text-muted-foreground">Recent scans (this device)</h2>
            <ul className="divide-y rounded-lg border bg-card text-sm">
              {recent.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="flex items-center gap-1.5">
                    {r.ok ? (
                      <BadgeCheck className="size-4 text-success" />
                    ) : (
                      <CircleAlert className="size-4 text-destructive" />
                    )}
                    <span className="text-xs">{new Date(r.at).toLocaleTimeString()}</span>
                  </span>
                  <span className={`text-xs font-medium ${r.ok ? "text-success" : "text-destructive"}`}>
                    {r.ok ? "Recorded" : "Not recorded"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {!identityLoading && !identity && (
        <footer className="px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <p className="text-center text-xs text-muted-foreground">
            Staff? Open{" "}
            <Link to="/attendance/staff-scan" className="underline hover:text-foreground">
              Staff scan
            </Link>
            .
          </p>
        </footer>
      )}
    </div>
  );
}

/** Demo-only participant picker — production identifies via the personal link. */
function IdentityPicker({ onIdentified }: { onIdentified: (p: DemoParticipant) => void }) {
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300);
  const [pending, setPending] = useState(false);
  const query = useQuery(() => listParticipants({ search: debounced || undefined, page: 1, pageSize: 6 }), [debounced]);

  async function choose(p: { id: string; full_name: string; participant_code: string }) {
    setPending(true);
    try {
      await identifyDemo(p.id);
      onIdentified({ id: p.id, full_name: p.full_name, participant_code: p.participant_code });
    } catch {
      // Stay on the picker; the error shows inline below.
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="bg-warning/10 text-[11px] text-warning border-warning/20">
          DEMO ONLY
        </Badge>
        <span className="text-xs text-muted-foreground">
          Pick who is scanning — production identifies you from your personal link.
        </span>
      </div>

      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search your name or code…"
        className="h-11 text-base"
        aria-label="Search participants"
        autoComplete="off"
      />

      {query.loading && <Skeleton className="h-24 w-full" />}
      {query.error && <p className="text-xs text-destructive">{query.error}</p>}

      {!query.loading && !query.error && (
        <ul className="divide-y rounded-lg border bg-card">
          {(query.data?.items ?? []).map((p) => (
            <li key={p.id}>
              <button
                type="button"
                disabled={pending}
                className="flex w-full items-center justify-between gap-2 px-3 py-3 text-left text-base hover:bg-muted/50 disabled:opacity-50"
                onClick={() => void choose(p)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.full_name}</span>
                  <span className="block text-xs text-muted-foreground">{p.participant_code}</span>
                </span>
                <Keyboard className="size-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
          {(query.data?.items.length ?? 0) === 0 && (
            <li className="px-3 py-3 text-sm text-muted-foreground">No participants match.</li>
          )}
        </ul>
      )}
    </div>
  );
}

function OutcomeCard({ outcome, onScanAgain }: { outcome: ScanOutcome; onScanAgain: () => void }) {
  if (outcome.ok) {
    return (
      <div
        role="status"
        className="flex flex-col items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-6 text-center"
      >
        <BadgeCheck className="size-10 text-success" />
        <p className="text-2xl font-semibold text-success">Recorded</p>
        <p className="text-sm text-foreground/80">
          {new Date(outcome.scannedAt).toLocaleString()}
        </p>
        {outcome.late && (
          <Badge variant="outline" className="bg-warning/10 text-warning border-warning/20">
            Late
          </Badge>
        )}
        <Button size="lg" className="mt-2 h-12 w-full text-base" onClick={onScanAgain}>
          <RefreshCw /> Scan again
        </Button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={`flex flex-col items-center gap-2 rounded-xl border p-6 text-center ${
        outcome.warning ? "border-warning/30 bg-warning/10" : "border-destructive/30 bg-destructive/10"
      }`}
    >
      <TriangleAlert className={`size-10 ${outcome.warning ? "text-warning" : "text-destructive"}`} />
      <p className={`text-xl font-semibold ${outcome.warning ? "text-warning" : "text-destructive"}`}>
        Not recorded
      </p>
      <p className="text-sm text-foreground/80">{outcome.message}</p>
      <Button size="lg" className="mt-2 h-12 w-full text-base" onClick={onScanAgain}>
        <RefreshCw /> Scan again
      </Button>
    </div>
  );
}

/** Human-readable hints per camera error kind (see IScannerError). */
function cameraFallbackText(error: IScannerError): string {
  switch (error.kind) {
    case "permission-denied":
      return "Camera permission was denied. Allow camera access for this site in your browser settings, then try again.";
    case "no-camera":
      return "No camera was found on this device. Ask the front desk to record you with Staff scan.";
    case "insecure-context":
      return "Cameras only work over HTTPS. Open this page from the secure link (https://…).";
    case "unsupported":
      return "This browser cannot scan QR codes. Use a current Chrome, Safari or Firefox, or ask staff to record you.";
    case "in-use":
      return "The camera is being used by another app. Close it and try again.";
    default:
      return `The camera could not start (${error.kind}). Ask the front desk to record you with Staff scan.`;
  }
}
