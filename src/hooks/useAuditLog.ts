import { http } from "@/lib/api";
import { authStore } from "@/store/auth";

/**
 * Records a client-side audit event for user actions (README Step 10 row 6).
 * Real enforcement is server-side; this adds UI-initiated context.
 * Never logs participant payloads or QR tokens (AGENTS.md).
 */
export function useAuditLog() {
  function record(action: string, resource: string, resourceId: string | null = null, detail: string | null = null) {
    const actor = authStore.getState().user?.name ?? "anonymous";
    void http
      .post("/audit-logs", { action, resource, resource_id: resourceId, detail: detail ? `${detail} (client)` : null, actor })
      .catch(() => undefined); // auditing must never break the user flow
  }

  return { record };
}
