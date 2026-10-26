import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ProgramStatusBadge } from "@/components/shared/StatusBadge";
import type { Program } from "@/types/domain";
import { formatDateRange } from "../utils";
import { QueryErrorCard } from "./QueryErrorCard";

interface OpenProgramsCardProps {
  programs: Program[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

/** "Open programs" quick list (GET /programs?status=open): dates, threshold, size. */
export function OpenProgramsCard({ programs, loading, error, onRetry }: OpenProgramsCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Open programs</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {loading && (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </>
        )}

        {!loading && error && <QueryErrorCard message={error} onRetry={onRetry} />}

        {!loading && !error && programs.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">No open programs.</p>
        )}

        {!loading &&
          !error &&
          programs.map((p) => (
            <Link
              key={p.id}
              to={`/programs/${p.id}`}
              className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-muted"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.name}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {formatDateRange(p.start_date, p.end_date)} · Threshold {p.threshold_percent}%
                </div>
              </div>
              <span className="text-xs tabular-nums text-muted-foreground">
                {p.participant_count} participants
              </span>
              <ProgramStatusBadge status={p.status} />
            </Link>
          ))}
      </CardContent>
    </Card>
  );
}
