import { useNavigate } from "react-router-dom";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/hooks/useAuth";
import { usePermission } from "@/hooks/usePermission";
import { Badge } from "@/components/ui/badge";

/** Top bar: current user, role, logout. Mock-mode banner when no API is configured. */
export function Topbar({ onOpenMenu }: { onOpenMenu?: () => void }) {
  const { user, logout } = useAuth();
  const { permissions } = usePermission();
  const navigate = useNavigate();
  const isMock = import.meta.env.DEV && !import.meta.env.VITE_API_URL;

  const initials = (user?.name ?? "?")
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b bg-card px-3">
      <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={onOpenMenu} aria-label="Open menu">
        ☰
      </Button>
      {isMock && (
        <Badge variant="outline" className="hidden bg-warning/10 text-warning border-warning/20 sm:inline-flex">
          Demo data (no API)
        </Badge>
      )}
      <div className="ml-auto flex items-center gap-2">
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted" aria-label="Account menu">
                <span className="hidden text-sm font-medium sm:inline">{user.name}</span>
                <Avatar className="size-6">
                  <AvatarFallback className="bg-primary text-[10px] text-primary-foreground">{initials}</AvatarFallback>
                </Avatar>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>
                <div className="text-sm">{user.name}</div>
                <div className="text-xs text-muted-foreground">{user.email}</div>
                <div className="mt-1 text-[10px] text-muted-foreground">
                  {permissions.includes("*") ? "all permissions" : `${permissions.length} permissions`}
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate("/verify")}>Verify a certificate</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  logout();
                  navigate("/login");
                }}
              >
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </header>
  );
}
