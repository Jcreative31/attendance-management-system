/** Typed API client for the roles module. Read-only in this build (no mutation endpoints). */
import { http, qs } from "@/lib/api";
import type { Paginated } from "@/types/api";
import type { Role } from "@/types/domain";

export function listRoles(): Promise<Paginated<Role>> {
  return http.get<Paginated<Role>>(`/roles${qs({ page: 1, page_size: 50 })}`);
}
