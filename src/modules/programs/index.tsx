import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { ProgramsPage } from "./pages/ProgramsPage";
import { ProgramDetailPage } from "./pages/ProgramDetailPage";

export const routes: RouteObject[] = [
  {
    path: "/programs",
    element: (
      <RequirePermission permission="programs:read">
        <ProgramsPage />
      </RequirePermission>
    ),
  },
  {
    path: "/programs/:id",
    element: (
      <RequirePermission permission="programs:read">
        <ProgramDetailPage />
      </RequirePermission>
    ),
  },
];
