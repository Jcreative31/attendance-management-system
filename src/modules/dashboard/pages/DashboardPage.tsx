import { Award, CalendarDays, LayoutDashboard, ListChecks, ScanLine, TriangleAlert } from "lucide-react";
import { KpiCard } from "@/components/shared/KpiCard";
import { PageHeader } from "@/components/shared/PageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { useQuery } from "@/hooks/useQuery";
import { getSummary, listOpenPrograms, listSessions } from "../api";
import { OpenProgramsCard } from "../components/OpenProgramsCard";
import { QuickActionsCard } from "../components/QuickActionsCard";
import { QueryErrorCard } from "../components/QueryErrorCard";
import { TodaySessionsCard } from "../components/TodaySessionsCard";
import { isToday, todayLabel } from "../utils";

/** Landing overview: KPI row, today's sessions, open programs and shortcuts. */
export function DashboardPage() {
  const summaryQuery = useQuery(getSummary, []);
  const sessionsQuery = useQuery(listSessions, []);
  const programsQuery = useQuery(listOpenPrograms, []);

  const todaySessions = (sessionsQuery.data?.items ?? []).filter((s) => isToday(s.starts_at));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Dashboard" icon={LayoutDashboard} description={todayLabel()} />

      {summaryQuery.loading ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : summaryQuery.error || !summaryQuery.data ? (
        <QueryErrorCard
          message={summaryQuery.error ?? "Dashboard summary is unavailable."}
          onRetry={summaryQuery.refetch}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <KpiCard label="Active programs" value={summaryQuery.data.active_programs} icon={CalendarDays} />
          <KpiCard label="Today's sessions" value={summaryQuery.data.today_sessions} icon={ListChecks} />
          <KpiCard label="Scans today" value={summaryQuery.data.scans_today} icon={ScanLine} tone="success" />
          <KpiCard
            label="Eligible now"
            value={summaryQuery.data.eligible_participants}
            icon={Award}
            tone="success"
            hint="open programs"
          />
          <KpiCard
            label="At risk"
            value={summaryQuery.data.at_risk_participants}
            icon={TriangleAlert}
            tone="warning"
          />
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <TodaySessionsCard
          sessions={todaySessions}
          loading={sessionsQuery.loading}
          error={sessionsQuery.error}
          onRetry={sessionsQuery.refetch}
        />
        <OpenProgramsCard
          programs={programsQuery.data?.items ?? []}
          loading={programsQuery.loading}
          error={programsQuery.error}
          onRetry={programsQuery.refetch}
        />
      </div>

      <QuickActionsCard />
    </div>
  );
}
