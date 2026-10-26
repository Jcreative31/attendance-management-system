import { NavLink } from "react-router-dom";
import { moduleGroups, modules } from "@/config/modules";
import { usePermission } from "@/hooks/usePermission";
import { cn } from "@/lib/utils";

/** Navy sidebar; groups and items filtered by permission (registry-driven). */
export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { can } = usePermission();

  return (
    <nav className="flex h-full w-56 shrink-0 flex-col gap-1 bg-sidebar p-2 text-sidebar-foreground">
      <div className="flex items-center gap-2 px-2 py-2">
        <span className="flex size-7 items-center justify-center rounded-md bg-sidebar-primary text-xs font-bold text-sidebar-primary-foreground">
          AMS
        </span>
        <div className="leading-tight">
          <div className="text-sm font-semibold">Attendance</div>
          <div className="text-[11px] text-sidebar-foreground/60">Management System</div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto pt-1">
        {moduleGroups.map((group) => {
          const items = modules.filter((m) => m.group === group && can(m.permission));
          if (items.length === 0) return null;
          return (
            <div key={group} className="mb-2">
              <div className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-sidebar-foreground/50">
                {group}
              </div>
              {items.map((m) => (
                <NavLink
                  key={m.key}
                  to={m.path}
                  end={m.path === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors",
                      isActive
                        ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                    )
                  }
                >
                  <m.icon className="size-4 shrink-0" />
                  <span className="truncate">{m.label}</span>
                </NavLink>
              ))}
            </div>
          );
        })}
      </div>
    </nav>
  );
}
