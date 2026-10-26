/** Typed API for the dashboard module — one aggregate plus two quick lists. */
import { http, qs } from "@/lib/api";
import type { Paginated } from "@/types/api";
import type { Program, Session } from "@/types/domain";
import type { DashboardSummary } from "./types";

/** GET /dashboard/summary — counters computed server-side (open programs, today). */
export function getSummary(): Promise<DashboardSummary> {
  return http.get("/dashboard/summary");
}

/**
 * GET /sessions — first page (newest first, all statuses).
 * The dashboard filters client-side for sessions starting today.
 */
export function listSessions(): Promise<Paginated<Session>> {
  return http.get(`/sessions${qs({ page: 1, page_size: 50, status: "all" })}`);
}

/** GET /programs?status=open — quick list for the "Open programs" card. */
export function listOpenPrograms(): Promise<Paginated<Program>> {
  return http.get(`/programs${qs({ status: "open", page: 1, page_size: 5 })}`);
}
