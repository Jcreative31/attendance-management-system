import type { RouteObject } from "react-router-dom";
import { RequirePermission } from "@/components/shared/RequirePermission";
import { CertificatesPage } from "./pages/CertificatesPage";
import { VerifyPage } from "./pages/VerifyPage";

export const routes: RouteObject[] = [
  {
    path: "/certificates",
    element: (
      <RequirePermission permission="certificates:read">
        <CertificatesPage />
      </RequirePermission>
    ),
  },
];

/** Public routes (no auth) — mounted outside the app shell. */
export const publicRoutes: RouteObject[] = [{ path: "/verify", element: <VerifyPage /> }];
