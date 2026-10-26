import { Navigate, Outlet, useLocation } from "react-router-dom";
import { authStore } from "@/store/auth";
import { storedLoginEmail, useAuth } from "@/hooks/useAuth";

/**
 * Auth gate for the app shell. In dev (mock mode) it silently restores the
 * last demo session by email (profile only — no token is stored).
 */
export function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();

  if (!user && import.meta.env.DEV && !import.meta.env.VITE_API_URL) {
    const email = storedLoginEmail();
    if (email) {
      // Restore demo session synchronously from the store side-effect below.
      void restoreDemoSession(email);
    }
  }

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return <Outlet />;
}

let restoring = false;
async function restoreDemoSession(email: string) {
  if (restoring) return;
  restoring = true;
  try {
    const { http } = await import("@/lib/api");
    const { user } = await http.post<{ user: import("@/types/domain").User }>("/auth/login", { email });
    authStore.setUser(user);
  } finally {
    restoring = false;
  }
}
