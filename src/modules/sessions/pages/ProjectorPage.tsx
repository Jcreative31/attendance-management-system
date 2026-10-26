import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import { ArrowLeft, RefreshCw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@/hooks/useQuery";
import { getSession, getScanCount } from "../api";
import { useSessionToken } from "../hooks/useSessionToken";
import type { ScanCount } from "../types";

/** Brand navy — QR uses white modules on this background (high contrast, hall-readable). */
const NAVY = "#0b2a5b";

/** min(60vmin, 560px), recomputed on resize. */
function computeQrSize(): number {
  if (typeof window === "undefined") return 480;
  return Math.round(Math.min(0.6 * Math.min(window.innerWidth, window.innerHeight), 560));
}

/**
 * Full-screen QR projector (fullscreenRoutes — no app shell).
 * Shows ONLY non-personal data: session name, venue, big rotating QR,
 * countdown to the next token and an aggregate scan counter.
 */
export function ProjectorPage() {
  const { id = "" } = useParams();
  const sessionQuery = useQuery(() => getSession(id), [id]);
  const session = sessionQuery.data;
  const isOpen = session?.status === "open";

  const {
    token,
    expiresAt,
    rotationSeconds,
    loading: tokenLoading,
    error: tokenError,
    refresh,
  } = useSessionToken(id, isOpen);

  // Countdown derived from expires_at: a 1s tick updates `now`, the remaining
  // time is computed (no setState inside the effect body).
  const [now, setNow] = useState(() => Date.now());
  const refreshedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!expiresAt) return;
    const interval = window.setInterval(() => {
      setNow(Date.now());
      if (Date.parse(expiresAt) - Date.now() <= 0 && refreshedFor.current !== expiresAt) {
        refreshedFor.current = expiresAt;
        refresh();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAt, refresh]);

  const secondsLeft = expiresAt ? Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000)) : null;

  // Live counter polled at the rotation interval; backing off on errors.
  // Only starts once the QR is actually displayed (token in hand).
  const [count, setCount] = useState<ScanCount | null>(null);
  const [countDown, setCountDown] = useState(false);

  useEffect(() => {
    if (!isOpen || !token || !id) return;
    let cancelled = false;
    const baseDelay = Math.max(1, rotationSeconds) * 1000; // never faster than rotation
    let delay = baseDelay;
    let timer: number | undefined;

    const poll = async () => {
      try {
        const res = await getScanCount(id);
        if (cancelled) return;
        setCount(res);
        setCountDown(false);
        delay = baseDelay; // restore after success
      } catch {
        if (cancelled) return;
        delay = Math.min(delay * 2, 60_000); // simple backoff, capped at 60s
        setCountDown(true);
      } finally {
        if (!cancelled) timer = window.setTimeout(poll, delay);
      }
    };
    void poll();

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [id, isOpen, token, rotationSeconds]);

  const [qrSize, setQrSize] = useState(computeQrSize);
  useEffect(() => {
    const onResize = () => setQrSize(computeQrSize());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const exitLink = (
    <Link
      to="/sessions"
      className="absolute top-4 right-5 flex items-center gap-1.5 text-base text-white/50 transition-colors hover:text-white"
    >
      <ArrowLeft className="size-5" /> Exit
    </Link>
  );

  const wrapper = (children: React.ReactNode) => (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-8 bg-[#0b2a5b] p-10 text-white">
      {exitLink}
      {children}
    </div>
  );

  if (sessionQuery.loading) {
    return wrapper(<p className="text-3xl text-white/70">Loading session…</p>);
  }

  if (!session) {
    return wrapper(
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-4xl font-bold">Session not found</p>
        <p className="text-2xl text-white/70">It may have been deleted.</p>
      </div>
    );
  }

  if (session.status !== "open") {
    return wrapper(
      <div className="flex flex-col items-center gap-4 text-center">
        <p className="text-4xl font-bold">{session.title}</p>
        <p className="text-3xl text-white/80">
          This session is {session.status === "draft" ? "not open yet" : "closed"}.
        </p>
        <p className="text-2xl text-white/60">Open the session to start the QR display.</p>
      </div>
    );
  }

  if (tokenError) {
    return wrapper(
      <div className="flex flex-col items-center gap-5 text-center">
        <p className="text-4xl font-bold">{session.title}</p>
        <p className="text-3xl text-white/80" role="alert">
          {tokenError.status === 403
            ? "You don't have permission to display this QR code."
            : "Couldn't load the QR token."}
        </p>
        {tokenError.status !== 403 && (
          <Button
            variant="outline"
            size="lg"
            className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
            onClick={refresh}
          >
            <RefreshCw /> Retry
          </Button>
        )}
      </div>
    );
  }

  return wrapper(
    <>
      <div className="text-center">
        <h1 className="text-5xl font-bold tracking-tight lg:text-6xl">{session.title}</h1>
        {session.venue && <p className="mt-3 text-3xl text-white/70 lg:text-4xl">{session.venue}</p>}
      </div>

      {token ? (
        <QRCodeSVG
          value={token}
          size={qrSize}
          level="M"
          bgColor={NAVY}
          fgColor="#ffffff"
          marginSize={2}
          role="img"
          aria-label="Attendance QR code"
        />
      ) : (
        <div
          className="flex items-center justify-center rounded-xl border-2 border-white/20 bg-white/5"
          style={{ width: qrSize, height: qrSize }}
        >
          <p className="text-3xl text-white/70" role="status">
            {tokenLoading ? "Preparing QR code…" : "Waiting for QR token…"}
          </p>
        </div>
      )}

      <div className="text-center">
        <p className="text-3xl font-semibold tabular-nums lg:text-4xl" aria-live="polite">
          {secondsLeft !== null ? `Refreshes in ${secondsLeft}s` : " "}
        </p>
        <p className="mt-2 flex items-center justify-center gap-2.5 text-2xl text-white/70 lg:text-3xl">
          <Users className="size-7" />
          {count ? (
            <span className="tabular-nums">
              {count.scanned} of {count.total} scanned
            </span>
          ) : (
            <span>{countDown ? "Live count unavailable — retrying…" : " "}</span>
          )}
        </p>
      </div>
    </>
  );
}
