import type { RouteObject } from "react-router-dom";
import { Outlet } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { AttendancePage } from "./pages/AttendancePage";
import { StaffScanPage } from "./pages/StaffScanPage";
import { ScanPage } from "./pages/ScanPage";

export const routes: RouteObject[] = [
  {
    path: "/attendance",
    element: (
      <RequirePermission permission="attendance:read">
        <Outlet />
      </RequirePermission>
    ),
    children: [
      { index: true, element: <AttendancePage /> },
      {
        path: "staff-scan",
        element: (
          <RequirePermission permission="attendance:staff-scan">
            <StaffScanPage />
          </RequirePermission>
        ),
      },
    ],
  },
];

/** Public routes (no auth): mobile scan screen. */
export const publicRoutes: RouteObject[] = [{ path: "/scan", element: <ScanPage /> }];
