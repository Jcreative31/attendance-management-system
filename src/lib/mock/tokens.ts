/**
 * Mock implementation of the session QR token design from README Step 8/14:
 * stateless signed token over (session id + time window), rotating every
 * rotation_seconds, with the previous window accepted for a grace period.
 *
 * In production this is HMAC-SHA256 computed and verified by the API only —
 * the frontend never generates or validates tokens (AGENTS.md domain rule).
 */
import { db } from "./db";

/** djb2-ish string hash standing in for HMAC in the browser mock. */
function sign(payload: string, secret: string): string {
  let h = 5381;
  const data = `${payload}|${secret}`;
  for (let i = 0; i < data.length; i++) {
    h = ((h << 5) + h + data.charCodeAt(i)) | 0;
  }
  return (h >>> 0).toString(36);
}

export interface TokenClaims {
  session_id: string;
  window_start: number; // seconds since epoch
}

export function issueToken(sessionId: string, nowMs = Date.now()): { token: string; expiresAt: string } {
  const rotation = db.settings.qr_rotation_seconds;
  const windowStart = Math.floor(nowMs / 1000 / rotation) * rotation;
  const payload = `${sessionId}.${windowStart}`;
  const token = `${payload}.${sign(payload, db.secret)}`;
  return { token, expiresAt: new Date((windowStart + rotation) * 1000).toISOString() };
}

export type TokenError = "invalid_token" | "expired_token";

export function verifyToken(token: string, nowMs = Date.now()): TokenClaims | TokenError {
  const parts = token.split(".");
  if (parts.length !== 3) return "invalid_token";
  const [sessionId, windowStr, signature] = parts;
  const windowStart = Number(windowStr);
  if (!sessionId || !Number.isFinite(windowStart)) return "invalid_token";

  const payload = `${sessionId}.${windowStart}`;
  if (sign(payload, db.secret) !== signature) return "invalid_token";

  const rotation = db.settings.qr_rotation_seconds;
  const grace = db.settings.qr_grace_seconds;
  const now = Math.floor(nowMs / 1000);
  const currentWindow = Math.floor(now / rotation) * rotation;

  // Accept current window, or the previous window inside the grace period.
  if (windowStart === currentWindow) return { session_id: sessionId, window_start: windowStart };
  if (windowStart === currentWindow - rotation && now - windowStart <= rotation + grace) {
    return { session_id: sessionId, window_start: windowStart };
  }
  return "expired_token";
}
