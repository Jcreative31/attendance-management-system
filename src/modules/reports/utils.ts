/** Display helpers — formatting only, never eligibility math. */

/** One decimal exactly as the API returned it; null (no sessions) renders "—". */
export function formatPercent(percent: number | null): string {
  return percent === null ? "—" : `${percent.toFixed(1)}%`;
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : "Request failed";
}
