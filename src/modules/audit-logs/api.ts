/** Typed API client for the audit-logs module (read-only). */
import { http, qs } from "@/lib/api";
import type { Paginated } from "@/types/api";
import type { AuditEvent } from "@/types/domain";
import type { AuditLogParams } from "./types";

export function listAuditEvents(params: AuditLogParams = {}): Promise<Paginated<AuditEvent>> {
  return http.get(
    `/audit-logs${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
      actor: params.actor,
      action: params.action && params.action !== "all" ? params.action : undefined,
    })}`
  );
}
