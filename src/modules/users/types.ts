import type { RoleName } from "@/types/domain";

/** Roles an admin can assign here (the participant role is not user-assignable). */
export type AssignableRole = Extract<RoleName, "admin" | "organizer" | "scanner" | "viewer">;

/** Options for the role select — keep in sync with the API's role list. */
export const ASSIGNABLE_ROLES: ReadonlyArray<{ value: AssignableRole; label: string }> = [
  { value: "admin", label: "Administrator" },
  { value: "organizer", label: "Organizer" },
  { value: "scanner", label: "Scanner / Staff" },
  { value: "viewer", label: "Viewer" },
];

/** Create/update payload for the users endpoints. */
export interface UserInput {
  name: string;
  email: string;
  role: AssignableRole;
}
