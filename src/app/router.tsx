import { createBrowserRouter, Navigate } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { RequireAuth } from "./RequireAuth";
import { LoginPage } from "./pages/LoginPage";
import { ForbiddenPage } from "./pages/ForbiddenPage";

import { routes as dashboardRoutes } from "@/modules/dashboard";
import { routes as programsRoutes } from "@/modules/programs";
import { routes as sessionsRoutes, fullscreenRoutes } from "@/modules/sessions";
import { routes as participantsRoutes } from "@/modules/participants";
import { routes as attendanceRoutes, publicRoutes as attendancePublicRoutes } from "@/modules/attendance";
import { routes as certificatesRoutes, publicRoutes as certificatePublicRoutes } from "@/modules/certificates";
import { routes as reportsRoutes } from "@/modules/reports";
import { routes as usersRoutes } from "@/modules/users";
import { routes as rolesRoutes } from "@/modules/roles";
import { routes as auditRoutes } from "@/modules/audit-logs";
import { routes as settingsRoutes } from "@/modules/settings";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  ...certificatePublicRoutes,
  ...attendancePublicRoutes,
  {
    element: <RequireAuth />,
    children: [
      ...fullscreenRoutes,
      {
        element: <AppLayout />,
        children: [
          { path: "/403", element: <ForbiddenPage /> },
          ...dashboardRoutes,
          ...programsRoutes,
          ...sessionsRoutes,
          ...attendanceRoutes,
          ...participantsRoutes,
          ...certificatesRoutes,
          ...reportsRoutes,
          ...usersRoutes,
          ...rolesRoutes,
          ...auditRoutes,
          ...settingsRoutes,
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
