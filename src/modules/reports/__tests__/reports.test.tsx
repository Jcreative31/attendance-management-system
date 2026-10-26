import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Paginated } from "@/types/api";
import type { Program } from "@/types/domain";
import { ReportsPage } from "../pages/ReportsPage";
import type { ByProgramReport, ReportRow, ReportSummary } from "../types";

// jsdom lacks these; Radix Select needs them.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});

const mocks = vi.hoisted(() => ({
  getByProgram: vi.fn(),
  getBelowThreshold: vi.fn(),
  exportReport: vi.fn(),
  listPrograms: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/modules/reports/api", () => ({
  getByProgram: mocks.getByProgram,
  getBelowThreshold: mocks.getBelowThreshold,
  exportReport: mocks.exportReport,
  listPrograms: mocks.listPrograms,
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}));

const PROGRAM: Program = {
  id: "prog_1",
  name: "Leadership Training 2026",
  description: null,
  start_date: "2026-01-05",
  end_date: "2026-03-05",
  threshold_percent: 95,
  status: "open",
  session_count: 12,
  participant_count: 12,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

function page<T>(items: T[], total = items.length): Paginated<T> {
  return { items, page: 1, page_size: 20, total };
}

function makeRow(over: Partial<ReportRow> = {}): ReportRow {
  return {
    participant_code: "P-0001",
    full_name: "Ayaan Rahman",
    organization: "MYC",
    counted_sessions: 20,
    attended: 19,
    percent: 95,
    status: "on_track",
    ...over,
  };
}

function fillerRows(
  status: ReportRow["status"],
  count: number,
  startAt: number,
  base: Partial<ReportRow>
): ReportRow[] {
  return Array.from({ length: count }, (_, i) =>
    makeRow({
      participant_code: `P-${String(startAt + i).padStart(4, "0")}`,
      full_name: `Participant ${startAt + i}`,
      status,
      ...base,
    })
  );
}

/** 12 rows matching the summary buckets: 5 on_track, 4 at_risk, 1 cannot_recover, 2 no_sessions. */
function makeRows(): ReportRow[] {
  return [
    makeRow({ participant_code: "P-0001", full_name: "Ayaan Rahman", attended: 19, percent: 95, status: "on_track" }),
    makeRow({
      participant_code: "P-0002",
      full_name: "Bianca Cruz",
      organization: "Greenfield Youth",
      attended: 19,
      percent: 94.9,
      status: "at_risk",
    }),
    makeRow({
      participant_code: "P-0003",
      full_name: "Dana Siddiqui",
      organization: null,
      attended: 0,
      counted_sessions: 0,
      percent: null,
      status: "no_sessions",
    }),
    makeRow({ participant_code: "P-0004", full_name: "Elias Haddad", attended: 12, percent: 60, status: "cannot_recover" }),
    ...fillerRows("on_track", 4, 5, { attended: 20, percent: 100 }),
    ...fillerRows("at_risk", 3, 9, { attended: 18, percent: 90 }),
    ...fillerRows("no_sessions", 1, 12, {
      attended: 0,
      counted_sessions: 0,
      percent: null,
      organization: null,
    }),
  ];
}

const SUMMARY: ReportSummary = {
  eligible: 0,
  on_track: 5,
  at_risk: 4,
  cannot_recover: 1,
  below_threshold: 0,
  no_sessions: 2,
};

function makeReport(over: Partial<ByProgramReport> = {}): ByProgramReport {
  return {
    program: { id: "prog_1", name: PROGRAM.name, threshold_percent: 95, status: "open" },
    summary: SUMMARY,
    rows: makeRows(),
    ...over,
  };
}

function renderPage() {
  return render(<ReportsPage />);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation((p: string) => p.length > 0);
  mocks.listPrograms.mockResolvedValue(page([PROGRAM]));
  mocks.getByProgram.mockResolvedValue(makeReport());
  mocks.getBelowThreshold.mockResolvedValue(page<ReportRow>([]));
  mocks.exportReport.mockResolvedValue(undefined);
});

describe("ReportsPage — by program", () => {
  it("renders summary KPIs from the API summary", async () => {
    renderPage();

    const kpis = await screen.findByRole("group", { name: "Eligibility summary" });
    // eligible + on_track = 0 + 5
    expect(within(kpis).getByText("At or above threshold")).toBeInTheDocument();
    expect(within(kpis).getByText("5")).toBeInTheDocument();
    expect(within(kpis).getByText("At risk")).toBeInTheDocument();
    expect(within(kpis).getByText("4")).toBeInTheDocument();
    expect(within(kpis).getByText("Cannot recover")).toBeInTheDocument();
    expect(within(kpis).getByText("1")).toBeInTheDocument();
    expect(within(kpis).getByText("Below threshold (final)")).toBeInTheDocument();
    expect(within(kpis).getByText("0")).toBeInTheDocument();

    expect(screen.getByRole("group", { name: "Status distribution" })).toBeInTheDocument();
    expect(mocks.getByProgram).toHaveBeenCalledWith("prog_1");
  });

  it("renders percent with one decimal and an em dash when null", async () => {
    renderPage();
    await screen.findByRole("group", { name: "Eligibility summary" });

    const nullRow = screen.getByText("P-0003").closest("tr") as HTMLElement;
    // Columns: code, name, organization, attended, percent, status → index 4.
    expect(within(nullRow).getAllByRole("cell")[4]).toHaveTextContent("—");

    const preciseRow = screen.getByText("P-0002").closest("tr") as HTMLElement;
    const percentCell = within(preciseRow).getAllByRole("cell")[4];
    expect(percentCell).toHaveTextContent("94.9%");
    expect(percentCell).not.toHaveTextContent("95%");
  });

  it("shows the empty state when the program has no participants", async () => {
    mocks.getByProgram.mockResolvedValue(
      makeReport({
        summary: {
          eligible: 0,
          on_track: 0,
          at_risk: 0,
          cannot_recover: 0,
          below_threshold: 0,
          no_sessions: 0,
        },
        rows: [],
      })
    );

    renderPage();

    expect(await screen.findByText("No participants are enrolled in this program yet.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Eligibility summary" })).not.toBeInTheDocument();
  });
});

describe("ReportsPage — export", () => {
  it("hides the export button without reports:export", async () => {
    mocks.can.mockImplementation(() => false);

    renderPage();
    await screen.findByRole("group", { name: "Eligibility summary" });

    expect(screen.queryByRole("button", { name: "Export CSV" })).not.toBeInTheDocument();
    expect(mocks.exportReport).not.toHaveBeenCalled();
  });

  it("exports the active tab's report and reminds that the export was logged", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByRole("group", { name: "Eligibility summary" });

    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(mocks.exportReport).toHaveBeenCalledWith("by-program", "prog_1"));

    await user.click(screen.getByRole("tab", { name: "Below threshold" }));
    await user.click(screen.getByRole("button", { name: "Export CSV" }));
    await waitFor(() => expect(mocks.exportReport).toHaveBeenCalledWith("below-threshold", "prog_1"));

    expect(mocks.toastSuccess).toHaveBeenCalledWith(expect.stringMatching(/logged/i));
    expect(mocks.toastError).not.toHaveBeenCalled();
  });
});

describe("ReportsPage — below threshold", () => {
  it("renders server-paginated rows on the below-threshold tab", async () => {
    const user = userEvent.setup();
    mocks.getBelowThreshold.mockResolvedValue(
      page(
        [makeRow({ participant_code: "P-0002", full_name: "Bianca Cruz", percent: 94.9, status: "at_risk" })],
        45
      )
    );

    renderPage();
    await screen.findByRole("group", { name: "Eligibility summary" });

    await user.click(screen.getByRole("tab", { name: "Below threshold" }));

    expect(await screen.findByText("Bianca Cruz")).toBeInTheDocument();
    expect(mocks.getBelowThreshold).toHaveBeenCalledWith(
      expect.objectContaining({ programId: "prog_1", page: 1, page_size: 20 })
    );
    // total 45 over page_size 20 → 3 pages; the footer is DataTable's pager.
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByText("45 records")).toBeInTheDocument();
  });

  it("shows the empty state when nobody is below the threshold", async () => {
    const user = userEvent.setup();

    renderPage();
    await screen.findByRole("group", { name: "Eligibility summary" });

    await user.click(screen.getByRole("tab", { name: "Below threshold" }));

    expect(await screen.findByText("No participants are below the threshold.")).toBeInTheDocument();
    expect(mocks.getBelowThreshold).toHaveBeenCalledWith(
      expect.objectContaining({ programId: "prog_1", search: undefined })
    );
  });
});
