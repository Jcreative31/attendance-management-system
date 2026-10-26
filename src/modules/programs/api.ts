/**
 * Typed API client for the programs module.
 * Percentages/eligibility are computed server-side; the UI only displays them.
 */
import { http, qs } from "@/lib/api";
import type { PageParams, Paginated } from "@/types/api";
import type { Program, ProgramDetail } from "@/types/domain";
import type { ProgramInput, ProgramStatusFilter } from "./types";

export function listPrograms(
  params: PageParams & { status?: ProgramStatusFilter } = {}
): Promise<Paginated<Program>> {
  return http.get(
    `/programs${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
      status: params.status,
    })}`
  );
}

export function getProgram(id: string): Promise<ProgramDetail> {
  return http.get<ProgramDetail>(`/programs/${encodeURIComponent(id)}`);
}

export function createProgram(input: ProgramInput): Promise<Program> {
  return http.post<Program>("/programs", input);
}

export function updateProgram(id: string, input: Partial<ProgramInput>): Promise<Program> {
  return http.put<Program>(`/programs/${encodeURIComponent(id)}`, input);
}

/** Finalizes eligibility for every participant — requires programs:close. */
export function closeProgram(id: string): Promise<Program> {
  return http.post<Program>(`/programs/${encodeURIComponent(id)}/close`, {});
}

export function deleteProgram(id: string): Promise<{ ok: boolean }> {
  return http.del<{ ok: boolean }>(`/programs/${encodeURIComponent(id)}`);
}
