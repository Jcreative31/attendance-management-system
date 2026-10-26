import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { getSessionToken } from "../api";

const DEFAULT_ROTATION_SECONDS = 30;

export interface UseSessionTokenResult {
  token: string | null;
  expiresAt: string | null;
  rotationSeconds: number;
  loading: boolean;
  error: ApiError | null;
  /** Requests a fresh token (used when the countdown hits zero). */
  refresh: () => void;
}

/**
 * Wraps GET /sessions/:id/token for the projector page.
 * Tokens are generated ONLY by the API — the frontend never creates or
 * validates them (one session = one token stream, so every projector for the
 * same session shows the same QR).
 */
export function useSessionToken(sessionId: string, enabled: boolean): UseSessionTokenResult {
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [rotationSeconds, setRotationSeconds] = useState(DEFAULT_ROTATION_SECONDS);
  const [error, setError] = useState<ApiError | null>(null);
  const [tick, setTick] = useState(0);

  const refresh = useCallback(() => {
    setError(null); // retrying: show "preparing" again instead of the stale error
    setTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!enabled || !sessionId) return;
    let cancelled = false;
    getSessionToken(sessionId)
      .then((res) => {
        if (cancelled) return;
        setToken(res.token);
        setExpiresAt(res.expires_at);
        setRotationSeconds(res.rotation_seconds > 0 ? res.rotation_seconds : DEFAULT_ROTATION_SECONDS);
        setError(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(
          e instanceof ApiError ? e : new ApiError(0, "error", e instanceof Error ? e.message : "Request failed")
        );
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, enabled, tick]);

  // Derived instead of a state set inside the effect: a previous token stays
  // visible while refreshing (no QR flicker), only the first load shows loading.
  const loading = enabled && token === null && error === null;

  return { token, expiresAt, rotationSeconds, loading, error, refresh };
}
