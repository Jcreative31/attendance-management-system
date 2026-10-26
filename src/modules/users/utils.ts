import type { RoleName } from "@/types/domain";
import { ASSIGNABLE_ROLES } from "./types";

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Request failed";
}

/** Display label for a role; falls back to the capitalised raw name. */
export function roleLabel(role: RoleName): string {
  const match = ASSIGNABLE_ROLES.find((r) => r.value === role);
  if (match) return match.label;
  return role.charAt(0).toUpperCase() + role.slice(1);
}
