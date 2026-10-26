import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { EligibilityStatus, SessionStatus } from "@/types/domain";

/** Attendance status colors: green = at/above threshold, amber = at risk, red = cannot recover. */
const ELIGIBILITY_STYLES: Record<EligibilityStatus, { label: string; className: string }> = {
  on_track: { label: "On track", className: "bg-success/10 text-success border-success/20" },
  at_risk: { label: "At risk", className: "bg-warning/10 text-warning border-warning/20" },
  cannot_recover: { label: "Cannot reach", className: "bg-destructive/10 text-destructive border-destructive/20" },
  eligible: { label: "Eligible", className: "bg-success/10 text-success border-success/20" },
  below_threshold: { label: "Below threshold", className: "bg-destructive/10 text-destructive border-destructive/20" },
  no_sessions: { label: "—", className: "bg-muted text-muted-foreground border-border" },
};

export function EligibilityBadge({ status, provisional }: { status: EligibilityStatus; provisional?: boolean }) {
  const style = ELIGIBILITY_STYLES[status];
  return (
    <Badge variant="outline" className={cn("px-1.5 py-0 text-[11px] font-medium", style.className)}>
      {style.label}
      {provisional && status !== "no_sessions" && <span className="ml-1 opacity-60">prov.</span>}
    </Badge>
  );
}

const SESSION_STYLES: Record<SessionStatus, { label: string; className: string }> = {
  draft: { label: "Draft", className: "bg-muted text-muted-foreground border-border" },
  open: { label: "Open", className: "bg-success/10 text-success border-success/20" },
  closed: { label: "Closed", className: "bg-secondary text-secondary-foreground border-border" },
};

export function SessionStatusBadge({ status }: { status: SessionStatus }) {
  const style = SESSION_STYLES[status];
  return (
    <Badge variant="outline" className={cn("px-1.5 py-0 text-[11px] font-medium", style.className)}>
      {style.label}
    </Badge>
  );
}

export function ProgramStatusBadge({ status }: { status: "open" | "closed" }) {
  return (
    <Badge variant="outline" className={cn("px-1.5 py-0 text-[11px] font-medium", status === "open" ? "bg-success/10 text-success border-success/20" : "bg-secondary text-secondary-foreground border-border")}>
      {status === "open" ? "Open" : "Closed"}
    </Badge>
  );
}
