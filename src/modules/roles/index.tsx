import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { RolesPage } from "./pages/RolesPage";

export const routes: RouteObject[] = [
  {
    path: "/roles",
    element: (
      <RequirePermission permission="roles:read">
        <RolesPage />
      </RequirePermission>
    ),
  },
];
