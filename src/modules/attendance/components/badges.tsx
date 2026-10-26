import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AttendanceMethod } from "@/types/domain";
import { METHOD_LABELS } from "../constants";

const METHOD_STYLES: Record<AttendanceMethod, string> = {
  qr: "bg-primary/10 text-primary border-primary/20",
  staff_scan: "bg-secondary text-secondary-foreground border-border",
  manual: "bg-warning/10 text-warning border-warning/20",
};

/** Small badge describing how a record was taken (manual = corrected). */
export function MethodBadge({ method }: { method: AttendanceMethod }) {
  return (
    <Badge variant="outline" className={cn("px-1.5 py-0 text-[11px] font-medium", METHOD_STYLES[method])}>
      {METHOD_LABELS[method]}
    </Badge>
  );
}

/** Amber "Late" badge, or an em dash for on-time records. */
export function LateBadge({ late }: { late: boolean }) {
  if (!late) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className="bg-warning/10 px-1.5 py-0 text-[11px] font-medium text-warning border-warning/20">
      Late
    </Badge>
  );
}
