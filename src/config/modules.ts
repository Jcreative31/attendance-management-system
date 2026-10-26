import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard, CalendarDays, ListChecks, Users, ScanLine,
  Award, BarChart3, Shield, ScrollText, Settings,
} from "lucide-react";

export type ModuleGroup = "Operations" | "Participants" | "Governance" | "Administration";

export interface AppModule {
  key: string; label: string; path: string;
  icon: LucideIcon; group: ModuleGroup; permission: string;
}

export const modules: AppModule[] = [
  { key: "dashboard", label: "Dashboard", path: "/", icon: LayoutDashboard, group: "Operations", permission: "dashboard:read" },
  { key: "programs", label: "Programs", path: "/programs", icon: CalendarDays, group: "Operations", permission: "programs:read" },
  { key: "sessions", label: "Sessions", path: "/sessions", icon: ListChecks, group: "Operations", permission: "sessions:read" },
  { key: "attendance", label: "Attendance", path: "/attendance", icon: ScanLine, group: "Operations", permission: "attendance:read" },
  { key: "participants", label: "Participants", path: "/participants", icon: Users, group: "Participants", permission: "participants:read" },
  { key: "certificates", label: "Certificates", path: "/certificates", icon: Award, group: "Participants", permission: "certificates:read" },
  { key: "reports", label: "Reports", path: "/reports", icon: BarChart3, group: "Governance", permission: "reports:read" },
  { key: "audit", label: "Audit Logs", path: "/audit-logs", icon: ScrollText, group: "Governance", permission: "audit:read" },
  { key: "users", label: "Users", path: "/users", icon: Users, group: "Administration", permission: "users:read" },
  { key: "roles", label: "Roles", path: "/roles", icon: Shield, group: "Administration", permission: "roles:read" },
  { key: "settings", label: "Settings", path: "/settings", icon: Settings, group: "Administration", permission: "settings:read" },
];

export const moduleGroups: ModuleGroup[] = ["Operations", "Participants", "Governance", "Administration"];
