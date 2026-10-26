import type { Certificate } from "@/types/domain";

/** List filter: every certificate, or narrow to one lifecycle state. */
export type CertificateStatusFilter = Certificate["status"] | "all";

/** GET /certificates query params — filtering/pagination happen server-side. */
export interface CertificateListParams {
  page?: number;
  page_size?: number;
  search?: string;
  programId?: string;
  status?: CertificateStatusFilter;
}

/** POST /certificates/issue — 201 with the number of certificates created. */
export interface IssueResult {
  issued: number;
}
