import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { UsersPage } from "./pages/UsersPage";

export const routes: RouteObject[] = [
  {
    path: "/users",
    element: (
      <RequirePermission permission="users:read">
        <UsersPage />
      </RequirePermission>
    ),
  },
];
