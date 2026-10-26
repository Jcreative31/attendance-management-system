import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SessionStatusBadge } from "@/components/shared/StatusBadge";
import type { Session } from "@/types/domain";
import { formatTimeRange } from "../utils";
import { QueryErrorCard } from "./QueryErrorCard";

interface TodaySessionsCardProps {
  /** Sessions already filtered to those starting today. */
  sessions: Session[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

/** "Today's sessions" card — compact list of sessions starting today. */
export function TodaySessionsCard({ sessions, loading, error, onRetry }: TodaySessionsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Today's sessions</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {loading && (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </>
        )}

        {!loading && error && <QueryErrorCard message={error} onRetry={onRetry} />}

        {!loading && !error && sessions.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">No sessions scheduled today</p>
        )}

        {!loading &&
          !error &&
          sessions.map((s) => (
            <Link
              key={s.id}
              to={`/sessions/${s.id}`}
              className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{s.title}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {s.program_name} · {formatTimeRange(s.starts_at, s.ends_at)}
                </div>
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">
                {s.scanned_count} / {s.enrolled_count}
              </span>
              <SessionStatusBadge status={s.status} />
            </Link>
          ))}
      </CardContent>
    </Card>
  );
}
