/** Typed API client for the settings module. Updates are audited server-side. */
import { http } from "@/lib/api";
import type { AppSettings } from "@/types/domain";

export function getSettings(): Promise<AppSettings> {
  return http.get<AppSettings>("/settings");
}

export function updateSettings(input: Partial<AppSettings>): Promise<AppSettings> {
  return http.put<AppSettings>("/settings", input);
}
