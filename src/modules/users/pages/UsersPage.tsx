import { useState } from "react";
import { Pencil, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { DataTable, type DataTableColumn } from "@/components/shared/DataTable";
import { PageHeader } from "@/components/shared/PageHeader";
import { usePermission } from "@/hooks/usePermission";
import type { RoleName, User } from "@/types/domain";
import { UserFormDialog } from "../components/UserFormDialog";
import { deleteUser, listUsers } from "../api";
import { errorMessage, roleLabel } from "../utils";

const ROLE_VARIANT: Record<RoleName, "default" | "secondary" | "outline" | "ghost"> = {
  admin: "default",
  organizer: "secondary",
  scanner: "outline",
  viewer: "ghost",
  participant: "secondary",
};

export function UsersPage() {
  const { can } = usePermission();

  // Bumped after mutations so the server-paginated table refetches.
  const [refreshKey, setRefreshKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = () => setRefreshKey((k) => k + 1);

  const runDelete = async () => {
    if (!deleting) return;
    // Client-side guard: never remove the last administrator.
    if (deleting.role === "admin") {
      try {
        const { items } = await listUsers({ page: 1, page_size: 200 });
        if (items.filter((u) => u.role === "admin").length <= 1) {
          toast.warning("This is the last administrator — promote another user to admin before deleting.");
          setDeleting(null);
          return;
        }
      } catch (e) {
        toast.error(errorMessage(e));
        setDeleting(null);
        return;
      }
    }
    setBusy(true);
    try {
      await deleteUser(deleting.id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<User>[] = [
    {
      key: "name",
      header: "Name",
      cell: (u) => <span className="font-medium">{u.name}</span>,
    },
    { key: "email", header: "Email", cell: (u) => <span className="text-muted-foreground">{u.email}</span> },
    {
      key: "role",
      header: "Role",
      cell: (u) => <Badge variant={ROLE_VARIANT[u.role]}>{roleLabel(u.role)}</Badge>,
    },
    {
      key: "permissions",
      header: "Permissions",
      cell: (u) => (
        <span
          className="text-xs text-muted-foreground"
          title={u.permissions.includes("*") ? "All permissions" : u.permissions.join(", ")}
        >
          {u.permissions.includes("*") ? "All" : u.permissions.length}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "w-0",
      cell: (u) => (
        <div className="flex items-center justify-end gap-1">
          {can("users:update") && (
            <Button variant="ghost" size="icon-xs" aria-label={`Edit ${u.name}`} onClick={() => setEditing(u)}>
              <Pencil />
            </Button>
          )}
          {can("users:delete") && (
            <Button variant="ghost" size="icon-xs" aria-label={`Delete ${u.name}`} onClick={() => setDeleting(u)}>
              <Trash2 />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Users"
        icon={Users}
        description="User accounts and their role assignments."
        actions={
          can("users:create") ? (
            <Button size="sm" onClick={() => setCreating(true)}>
              <UserPlus /> Add user
            </Button>
          ) : undefined
        }
      />

      <DataTable<User>
        columns={columns}
        fetchPage={({ page, page_size, search }) => listUsers({ page, page_size, search })}
        filterKey={String(refreshKey)}
        rowKey={(u) => u.id}
        searchPlaceholder="Search users…"
        emptyMessage="No users found."
      />

      <UserFormDialog open={creating} onOpenChange={setCreating} onSaved={refresh} />
      <UserFormDialog
        open={editing !== null}
        onOpenChange={(o) => {
          if (!o) setEditing(null);
        }}
        user={editing}
        onSaved={refresh}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => {
          if (!o) setDeleting(null);
        }}
        title="Delete user?"
        description={`${deleting?.name ?? ""} (${deleting?.email ?? ""}) will lose access immediately. This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        loading={busy}
        onConfirm={runDelete}
      />
    </div>
  );
}
