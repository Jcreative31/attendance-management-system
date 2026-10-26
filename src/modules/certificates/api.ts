/**
 * Typed API client for the certificates module.
 * The API decides eligibility and issuance; the UI only displays and triggers.
 */
import { http, qs } from "@/lib/api";
import type { PageParams, Paginated } from "@/types/api";
import type { Certificate, CertificateVerification, Program } from "@/types/domain";
import type { CertificateListParams, IssueResult } from "./types";

export function listCertificates(
  params: CertificateListParams = {}
): Promise<Paginated<Certificate>> {
  return http.get(
    `/certificates${qs({
      page: params.page,
      page_size: params.page_size,
      search: params.search,
      programId: params.programId,
      status: params.status,
    })}`
  );
}

/**
 * Issues certificates to every eligible participant of a program — requires
 * certificates:issue. The API rejects open programs (400 program_open).
 */
export function issueCertificates(programId: string): Promise<IssueResult> {
  return http.post<IssueResult>("/certificates/issue", { program_id: programId });
}

/** Revokes one certificate with a required reason — audited (400 reason_required). */
export function revokeCertificate(id: string, reason: string): Promise<Certificate> {
  return http.post<Certificate>(`/certificates/${encodeURIComponent(id)}/revoke`, { reason });
}

/** Public verification (no auth) — exposes name + program only. */
export function verifyCertificate(code: string): Promise<CertificateVerification> {
  return http.get<CertificateVerification>(`/verify/${encodeURIComponent(code)}`);
}

/** Programs for the filter Select (status is checked for the issue action). */
export function listPrograms(params: PageParams = {}): Promise<Paginated<Program>> {
  return http.get(
    `/programs${qs({ page: params.page, page_size: params.page_size, search: params.search })}`
  );
}
