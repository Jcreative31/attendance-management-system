/**
 * Shared helpers for the dev-only mock API: request/response types plus
 * audit, pagination, search and permission checks used by every handler
 * module (handlers.ts, import.ts).
 */
import { db, nextId } from "./db";
import type { PageParams, Paginated } from "@/types/api";

export interface MockRequest {
  method: string;
  path: string; // e.g. /participants?programId=x&page=1
  body: Record<string, unknown> | undefined;
  headers: Record<string, string>;
  actor: string; // user name from the auth store; "public" for unauthenticated
  can: (permission: string) => boolean;
}

export interface MockResponse {
  status: number;
  body: unknown;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function audit(
  actor: string,
  action: string,
  resource: string,
  resourceId: string | null,
  detail: string | null = null
) {
  db.audit.unshift({
    id: nextId("ev"),
    actor,
    action,
    resource,
    resource_id: resourceId,
    at: new Date().toISOString(),
    detail,
  });
}

export function paginate<T>(rows: T[], params: PageParams): Paginated<T> {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(200, Math.max(1, params.page_size ?? 20));
  return {
    items: rows.slice((page - 1) * pageSize, (page - 1) * pageSize + pageSize),
    page,
    page_size: pageSize,
    total: rows.length,
  };
}

export function matchSearch(haystack: string, search?: string): boolean {
  if (!search) return true;
  return haystack.toLowerCase().includes(search.toLowerCase());
}

export function requirePerm(req: MockRequest, permission: string): MockResponse | null {
  if (!req.can(permission)) {
    return { status: 403, body: { code: "forbidden", message: `Missing permission: ${permission}` } };
  }
  return null;
}
