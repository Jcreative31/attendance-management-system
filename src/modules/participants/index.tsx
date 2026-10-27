import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { ParticipantsPage } from "./pages/ParticipantsPage";
import { ParticipantDetailPage } from "./pages/ParticipantDetailPage";
import { ImportPage } from "./pages/ImportPage";

export const routes: RouteObject[] = [
  {
    path: "/participants",
    element: (
      <RequirePermission permission="participants:read">
        <ParticipantsPage />
      </RequirePermission>
    ),
  },
  {
    path: "/participants/import",
    element: (
      <RequirePermission permission="participants:import">
        <ImportPage />
      </RequirePermission>
    ),
  },
  {
    path: "/participants/:id",
    element: (
      <RequirePermission permission="participants:read">
        <ParticipantDetailPage />
      </RequirePermission>
    ),
  },
];
