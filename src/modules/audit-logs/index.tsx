import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { AuditLogsPage } from "./pages/AuditLogsPage";

export const routes: RouteObject[] = [
  {
    path: "/audit-logs",
    element: (
      <RequirePermission permission="audit:read">
        <AuditLogsPage />
      </RequirePermission>
    ),
  },
];
