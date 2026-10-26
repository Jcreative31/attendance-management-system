import { Navigate } from "react-router-dom";
import { usePermission } from "@/hooks/usePermission";

/** Route/section guard: redirects to /403 when the permission is missing. */
export function RequirePermission({ permission, children }: { permission: string; children: React.ReactNode }) {
  const { can } = usePermission();
  return can(permission) ? <>{children}</> : <Navigate to="/403" replace />;
}
