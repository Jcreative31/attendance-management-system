import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { DashboardPage } from "./pages/DashboardPage";

export const routes: RouteObject[] = [
  {
    path: "/",
    element: (
      <RequirePermission permission="dashboard:read">
        <DashboardPage />
      </RequirePermission>
    ),
  },
];
