import { useState } from "react";
import { ChevronDown, ChevronRight, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/PageHeader";
import { useQuery } from "@/hooks/useQuery";
import type { Role } from "@/types/domain";
import { listRoles } from "../api";
import { groupPermissions, permissionCountLabel } from "../utils";

/** Read-only role card with an inline disclosure listing grouped permissions. */
function RoleCard({ role }: { role: Role }) {
  const [open, setOpen] = useState(false);
  const groups = groupPermissions(role.permissions);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <CardTitle>{role.label}</CardTitle>
            <CardDescription className="font-mono text-xs">
              {role.name} · {permissionCountLabel(role.permissions)}
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="xs"
            aria-expanded={open}
            aria-label={`${open ? "Hide" : "Show"} ${role.label} permissions`}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <ChevronDown /> : <ChevronRight />} Permissions
          </Button>
        </div>
      </CardHeader>
      {open && (
        <CardContent className="flex flex-col gap-2">
          {groups.map((group) => (
            <div key={group.module} className="flex flex-wrap items-center gap-1.5">
              <span className="w-24 shrink-0 font-mono text-xs font-medium text-muted-foreground">
                {group.module}
              </span>
              <div className="flex flex-wrap gap-1">
                {group.permissions.map((permission) => (
                  <Badge key={permission} variant="outline" className="h-5 font-mono text-[11px]">
                    {permission}
                  </Badge>
                ))}
              </div>
            </div>
          ))}
        </CardContent>
      )}
    </Card>
  );
}

export function RolesPage() {
  const { data, loading, error } = useQuery(() => listRoles(), []);
  const roles = data?.items ?? [];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Roles"
        icon={Shield}
        description="Role editing is managed by administrators via configuration."
      />

      {loading && (
        <div className="grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      )}
      {!loading && error && <p className="text-sm text-destructive">{error}</p>}
      {!loading && !error && (
        <div className="grid gap-3 sm:grid-cols-2">
          {roles.map((role) => (
            <RoleCard key={role.id} role={role} />
          ))}
        </div>
      )}
    </div>
  );
}
