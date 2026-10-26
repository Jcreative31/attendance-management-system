import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { SettingsPage } from "./pages/SettingsPage";

export const routes: RouteObject[] = [
  {
    path: "/settings",
    element: (
      <RequirePermission permission="settings:read">
        <SettingsPage />
      </RequirePermission>
    ),
  },
];
