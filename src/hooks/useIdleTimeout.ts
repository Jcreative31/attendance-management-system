import { useEffect } from "react";
import { useAuth } from "./useAuth";

/**
 * Auto-logout staff accounts after inactivity (README Step 10 row 5).
 * Default 30 minutes; resets on pointer, key, touch and visibility activity.
 */
const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;
const EVENTS: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart", "mousemove"];

export function useIdleTimeout(timeoutMs: number = DEFAULT_TIMEOUT_MS) {
  const { user, logout } = useAuth();

  useEffect(() => {
    if (!user) return;
    let timer: ReturnType<typeof setTimeout>;

    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(logout, timeoutMs);
    };

    for (const event of EVENTS) window.addEventListener(event, reset, { passive: true });
    reset();

    return () => {
      clearTimeout(timer);
      for (const event of EVENTS) window.removeEventListener(event, reset);
    };
  }, [user, logout, timeoutMs]);
}
