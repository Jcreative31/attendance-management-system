/**
 * Typed API client for the reports module.
 * The API is the source of truth for percentages/eligibility; exports are
 * permissioned (reports:export) and audited server-side because they contain PII.
 */
import { downloadCsv, http, qs } from "@/lib/api";
import type { PageParams, Paginated } from "@/types/api";
import type { Program } from "@/types/domain";
import type { ByProgramReport, ReportRow, ReportTab } from "./types";

/** Summary for one program: exact rows (capped at 500) + full-count buckets. */
export function getByProgram(programId: string): Promise<ByProgramReport> {
  return http.get<ByProgramReport>(`/reports/by-program${qs({ programId })}`);
}

/** At-risk / cannot-recover / below-threshold rows — server-side paginated + searchable. */
export function getBelowThreshold(
  params: PageParams & { programId: string }
): Promise<Paginated<ReportRow>> {
  return http.get<Paginated<ReportRow>>(
    `/reports/below-threshold${qs({
      programId: params.programId,
      page: params.page,
      page_size: params.page_size,
      search: params.search,
    })}`
  );
}

/** Triggers a CSV download; the server audits every export (it contains PII). */
export function exportReport(report: ReportTab, programId: string): Promise<void> {
  return downloadCsv(`/reports/export${qs({ report, programId })}`);
}

export function listPrograms(params: PageParams = {}): Promise<Paginated<Program>> {
  return http.get<Paginated<Program>>(
    `/programs${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
    })}`
  );
}
