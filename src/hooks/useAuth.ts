import { useAuthStore, authStore } from "@/store/auth";
import { http } from "@/lib/api";
import type { User } from "@/types/domain";

const SESSION_KEY = "attendance.user.email"; // profile only, never a token

/** Current user, login, logout. Auth itself is an httpOnly cookie on the API. */
export function useAuth() {
  const user = useAuthStore((s) => s.user);

  async function login(email: string, password: string): Promise<User> {
    void password; // real auth happens server-side; the mock accepts any password
    const { user: loggedIn } = await http.post<{ user: User }>("/auth/login", { email });
    authStore.setUser(loggedIn);
    sessionStorage.setItem(SESSION_KEY, email);
    return loggedIn;
  }

  function logout() {
    void http.post("/auth/logout", {}).catch(() => undefined);
    authStore.setUser(null);
    sessionStorage.removeItem(SESSION_KEY);
  }

  return { user, login, logout };
}

export function storedLoginEmail(): string | null {
  return sessionStorage.getItem(SESSION_KEY);
}
