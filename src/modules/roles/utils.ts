export interface PermissionGroup {
  module: string;
  /** Action part after the ":" (e.g. "read" for programs:read); "*" passes through. */
  permissions: string[];
}

/**
 * Groups permissions by the module prefix before the ":" —
 * e.g. ["programs:read", "programs:create"] → group "programs" with [read, create].
 * The wildcard "*" (admin) lands in an "all" group.
 */
export function groupPermissions(permissions: string[]): PermissionGroup[] {
  const groups = new Map<string, string[]>();
  for (const permission of permissions) {
    const [module, action] = permission.includes(":") ? permission.split(":") : ["all", permission];
    const list = groups.get(module) ?? [];
    list.push(action);
    groups.set(module, list);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, perms]) => ({ module, permissions: perms }));
}

/** "All permissions" for the wildcard admin role, otherwise the plain count. */
export function permissionCountLabel(permissions: string[]): string {
  if (permissions.includes("*")) return "All permissions";
  return `${permissions.length} permission${permissions.length === 1 ? "" : "s"}`;
}
