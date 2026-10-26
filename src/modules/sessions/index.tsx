import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { SessionsPage } from "./pages/SessionsPage";
import { SessionDetailPage } from "./pages/SessionDetailPage";
import { ProjectorPage } from "./pages/ProjectorPage";

export const routes: RouteObject[] = [
  {
    path: "/sessions",
    element: (
      <RequirePermission permission="sessions:read">
        <SessionsPage />
      </RequirePermission>
    ),
  },
  {
    path: "/sessions/:id",
    element: (
      <RequirePermission permission="sessions:read">
        <SessionDetailPage />
      </RequirePermission>
    ),
  },
];

/** Full-screen routes (no sidebar/topbar): projector QR view. */
export const fullscreenRoutes: RouteObject[] = [
  {
    path: "/sessions/:id/projector",
    element: (
      <RequirePermission permission="sessions:open">
        <ProjectorPage />
      </RequirePermission>
    ),
  },
];
