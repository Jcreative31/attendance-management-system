/**
 * Typed API client with CSRF protection (README Step 10).
 * In dev, requests are routed to the in-browser mock when VITE_API_URL is unset.
 */
import { authStore } from "@/store/auth";
import { mockEnabled } from "./env";

const base = import.meta.env.VITE_API_URL as string | undefined;

/** Lazy so the mock seed never enters production bundles. */
let mockPromise: Promise<typeof import("./mock")> | null = null;
function loadMock() {
  if (!mockPromise) mockPromise = import("./mock");
  return mockPromise;
}

function csrf(): string {
  return document.cookie.split("; ").find((c) => c.startsWith("csrf="))?.split("=")[1] ?? "";
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/**
 * FormData → plain object for the in-browser mock (a real API parses
 * multipart itself). Values that look like JSON — the import column
 * mapping — are parsed back into objects.
 */
function formDataToObject(form: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string" && /^[[{]/.test(value.trim())) {
      try {
        out[key] = JSON.parse(value);
        continue;
      } catch {
        // not JSON after all — keep the raw string
      }
    }
    out[key] = value;
  }
  return out;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const isMultipart = typeof FormData !== "undefined" && init.body instanceof FormData;
  const parsedBody = isMultipart
    ? formDataToObject(init.body as FormData)
    : init.body
      ? JSON.parse(init.body as string)
      : undefined;

  if (mockEnabled) {
    const { mockFetch } = await loadMock();
    const res = await mockFetch(
      method,
      path,
      parsedBody,
      {},
      authStore.getState().user?.name ?? "public",
      authStore.can
    );
    if (res.status >= 400) {
      const err = res.body as { code?: string; message?: string };
      throw new ApiError(res.status, err.code ?? "error", err.message ?? `Request failed (${res.status})`);
    }
    return res.body as T;
  }

  const res = await fetch(`${base}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      // Multipart bodies must keep the browser-generated Content-Type boundary.
      ...(isMultipart ? {} : { "Content-Type": "application/json" }),
      ...(method !== "GET" ? { "X-CSRF-Token": csrf() } : {}),
      ...init.headers,
    },
  });
  if (res.status === 401) window.location.assign("/login");
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
    throw new ApiError(res.status, err.code ?? "error", err.message ?? `${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

/** Helpers for ergonomic module APIs. */
export const http = {
  get: <T>(path: string) => api<T>(path),
  post: <T>(path: string, body: unknown) => api<T>(path, { method: "POST", body: JSON.stringify(body) }),
  /** Multipart upload (file + fields); the browser sets the boundary. */
  postForm: <T>(path: string, form: FormData) => api<T>(path, { method: "POST", body: form }),
  put: <T>(path: string, body: unknown) => api<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  del: <T>(path: string) => api<T>(path, { method: "DELETE" }),
};

/** Builds a query string, skipping empty values. */
export function qs(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const str = search.toString();
  return str ? `?${str}` : "";
}

/**
 * Triggers a CSV download. Mock mode returns { filename, content };
 * a real API streams the file (permissioned + audited server-side).
 */
export async function downloadCsv(path: string): Promise<void> {
  if (mockEnabled) {
    const { mockFetch } = await loadMock();
    const res = await mockFetch("GET", path, undefined, {}, authStore.getState().user?.name ?? "public", authStore.can);
    if (res.status >= 400) throw new ApiError(res.status, "export_failed", "Export failed");
    const { filename, content } = res.body as { filename: string; content: string };
    triggerDownload(filename, new Blob([content], { type: "text/csv;charset=utf-8" }));
    return;
  }
  const res = await fetch(`${base}${path}`, { credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, "export_failed", "Export failed");
  const disposition = res.headers.get("Content-Disposition") ?? "";
  const filename = disposition.match(/filename="?([^"]+)"?/)?.[1] ?? "export.csv";
  triggerDownload(filename, await res.blob());
}

function triggerDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
