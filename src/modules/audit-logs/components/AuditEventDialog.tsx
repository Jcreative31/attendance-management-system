import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AuditEvent } from "@/types/domain";
import { formatDateTime } from "../utils";

interface AuditEventDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  event: AuditEvent | null;
}

/** Read-only detail view of a single audit event (the log itself is immutable). */
export function AuditEventDialog({ open, onOpenChange, event }: AuditEventDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Audit event</DialogTitle>
          <DialogDescription className="text-xs">
            {event ? formatDateTime(event.at) : ""}
          </DialogDescription>
        </DialogHeader>
        {event && (
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Actor</dt>
              <dd className="truncate">{event.actor}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Action</dt>
              <dd>
                <Badge variant="secondary">{event.action}</Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-xs text-muted-foreground">Resource</dt>
              <dd className="flex items-center gap-1.5 truncate">
                {event.resource}
                {event.resource_id && (
                  <span className="font-mono text-xs text-muted-foreground">{event.resource_id}</span>
                )}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs text-muted-foreground">Detail</dt>
              <dd className="whitespace-pre-wrap break-words rounded-md bg-muted/50 p-2 font-mono text-xs">
                {event.detail ?? "—"}
              </dd>
            </div>
          </dl>
        )}
      </DialogContent>
    </Dialog>
  );
}
