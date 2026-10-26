import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { ParticipantsPage } from "./pages/ParticipantsPage";
import { ParticipantDetailPage } from "./pages/ParticipantDetailPage";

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
    path: "/participants/:id",
    element: (
      <RequirePermission permission="participants:read">
        <ParticipantDetailPage />
      </RequirePermission>
    ),
  },
];
