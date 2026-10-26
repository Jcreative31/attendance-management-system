import { DataTable } from "@/components/shared/DataTable";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { Paginated } from "@/types/api";
import type { AttendanceRecord } from "@/types/domain";
import { listParticipantHistory } from "../api";
import { LateBadge, MethodBadge } from "./badges";

interface HistorySheetProps {
  record: AttendanceRecord | null;
  onOpenChange: (open: boolean) => void;
}

/** Server-paginated attendance history for one participant (last 5 events page). */
export function HistorySheet({ record, onOpenChange }: HistorySheetProps) {
  return (
    <Sheet open={record !== null} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader className="border-b">
          <SheetTitle className="text-base">Attendance history</SheetTitle>
          <SheetDescription className="text-xs">
            {record ? `${record.participant_name} (${record.participant_code})` : ""}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto p-3">
          {record && <HistoryTable participantId={record.participant_id} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function HistoryTable({ participantId }: { participantId: string }) {
  return (
    <DataTable<AttendanceRecord>
      columns={[
        {
          key: "session",
          header: "Session",
          cell: (r) => (
            <div className="flex flex-col leading-tight">
              <span className="truncate font-medium">{r.session_title}</span>
            </div>
          ),
        },
        {
          key: "scanned_at",
          header: "When",
          cell: (r) => <span className="whitespace-nowrap text-xs">{new Date(r.scanned_at).toLocaleString()}</span>,
        },
        {
          key: "method",
          header: "Method",
          cell: (r) => <MethodBadge method={r.method} />,
        },
        {
          key: "late",
          header: "Late",
          cell: (r) => <LateBadge late={r.late} />,
        },
      ]}
      fetchPage={({ page, page_size }): Promise<Paginated<AttendanceRecord>> =>
        listParticipantHistory(participantId, page, page_size)
      }
      rowKey={(r) => r.id}
      searchable={false}
      defaultPageSize={10}
      emptyMessage="No attendance recorded yet."
    />
  );
}
