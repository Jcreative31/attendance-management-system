import { useAuthStore } from "@/store/auth";

const NO_PERMS: string[] = [];

/** `can("attendance:correct")` checks. UX only — the API enforces the same rules. */
export function usePermission() {
  const permissions = useAuthStore((s) => s.user?.permissions ?? NO_PERMS);
  const can = (p: string) => permissions.includes("*") || permissions.includes(p);
  return { can, permissions };
}
