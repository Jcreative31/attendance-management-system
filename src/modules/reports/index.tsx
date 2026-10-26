import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { ReportsPage } from "./pages/ReportsPage";

export const routes: RouteObject[] = [
  {
    path: "/reports",
    element: (
      <RequirePermission permission="reports:read">
        <ReportsPage />
      </RequirePermission>
    ),
  },
];
