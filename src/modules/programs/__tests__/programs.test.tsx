import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Program, ProgramDetail } from "@/types/domain";
import { ProgramsPage } from "../pages/ProgramsPage";
import { ProgramDetailPage } from "../pages/ProgramDetailPage";

const mocks = vi.hoisted(() => ({
  listPrograms: vi.fn(),
  getProgram: vi.fn(),
  createProgram: vi.fn(),
  updateProgram: vi.fn(),
  closeProgram: vi.fn(),
  deleteProgram: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
}));

vi.mock("@/modules/programs/api", () => ({
  listPrograms: mocks.listPrograms,
  getProgram: mocks.getProgram,
  createProgram: mocks.createProgram,
  updateProgram: mocks.updateProgram,
  closeProgram: mocks.closeProgram,
  deleteProgram: mocks.deleteProgram,
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

function makeProgram(over: Partial<Program> = {}): Program {
  return {
    id: "prog_lead",
    name: "Leadership Training 2026",
    description: "Flagship program",
    start_date: "2026-01-15",
    end_date: "2026-03-15",
    threshold_percent: 95,
    status: "open",
    session_count: 20,
    participant_count: 700,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}

function makeDetail(over: Partial<ProgramDetail> = {}): ProgramDetail {
  return {
    ...makeProgram(),
    counted_sessions: 12,
    eligible_count: 520,
    at_risk_count: 180,
    ...over,
  };
}

function renderList() {
  return render(
    <MemoryRouter>
      <ProgramsPage />
    </MemoryRouter>
  );
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={["/programs/prog_lead"]}>
      <Routes>
        <Route path="/programs/:id" element={<ProgramDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation(() => true);
});

describe("ProgramsPage", () => {
  it("renders program rows from the server-paginated list", async () => {
    mocks.listPrograms.mockResolvedValue({
      items: [
        makeProgram(),
        makeProgram({ id: "prog_orient", name: "New Employee Orientation", status: "closed", threshold_percent: 90 }),
      ],
      page: 1,
      page_size: 20,
      total: 2,
    });

    renderList();

    expect(await screen.findByText("Leadership Training 2026")).toBeInTheDocument();
    expect(screen.getByText("New Employee Orientation")).toBeInTheDocument();
    expect(screen.getByText("95%")).toBeInTheDocument();
    expect(screen.getByText("90%")).toBeInTheDocument();
    // "Closed" matches both the status filter tab and the row badge.
    expect(screen.getAllByText("Closed")).toHaveLength(2);
    expect(mocks.listPrograms).toHaveBeenCalledWith(expect.objectContaining({ page: 1, status: "all" }));
  });

  it("filters by status server-side via the tabs", async () => {
    const user = userEvent.setup();
    mocks.listPrograms.mockResolvedValue({ items: [], page: 1, page_size: 20, total: 0 });

    renderList();
    await screen.findByText("No programs found.");

    await user.click(screen.getByRole("tab", { name: "Closed" }));

    await waitFor(() =>
      expect(mocks.listPrograms).toHaveBeenCalledWith(expect.objectContaining({ status: "closed" }))
    );
  });

  it("validates the create form (empty name, threshold 0) and prefills the default threshold", async () => {
    const user = userEvent.setup();
    mocks.listPrograms.mockResolvedValue({ items: [makeProgram()], page: 1, page_size: 20, total: 1 });

    renderList();
    await user.click(await screen.findByRole("button", { name: "New program" }));

    // Default threshold comes from DEFAULT_ATTENDANCE_THRESHOLD (95), not a hard-code in the page.
    expect(screen.getByLabelText("Attendance threshold (%)")).toHaveValue(95);

    // Empty name is rejected.
    await user.click(screen.getByRole("button", { name: "Create program" }));
    expect(await screen.findByText("Program name must be at least 2 characters")).toBeInTheDocument();
    expect(mocks.createProgram).not.toHaveBeenCalled();

    // Threshold 0 is rejected.
    await user.type(screen.getByLabelText("Program name"), "Test program");
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-01-05" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-02-05" } });
    const threshold = screen.getByLabelText("Attendance threshold (%)");
    // userEvent.clear is unreliable on number inputs in jsdom; set the value directly.
    fireEvent.change(threshold, { target: { value: "0" } });
    await user.click(screen.getByRole("button", { name: "Create program" }));
    expect(await screen.findByText("Threshold must be at least 1%")).toBeInTheDocument();
    expect(mocks.createProgram).not.toHaveBeenCalled();
  });

  it("creates a valid program and refetches the list", async () => {
    const user = userEvent.setup();
    mocks.listPrograms.mockResolvedValue({ items: [makeProgram()], page: 1, page_size: 20, total: 1 });
    mocks.createProgram.mockResolvedValue(makeProgram({ id: "prog_new", name: "Test program" }));

    renderList();
    await user.click(await screen.findByRole("button", { name: "New program" }));
    await user.type(screen.getByLabelText("Program name"), "Test program");
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2026-01-05" } });
    fireEvent.change(screen.getByLabelText("End date"), { target: { value: "2026-02-05" } });
    await user.click(screen.getByRole("button", { name: "Create program" }));

    await waitFor(() =>
      expect(mocks.createProgram).toHaveBeenCalledWith({
        name: "Test program",
        description: undefined,
        start_date: "2026-01-05",
        end_date: "2026-02-05",
        threshold_percent: 95,
      })
    );
    await waitFor(() => expect(mocks.listPrograms).toHaveBeenCalledTimes(2));
  });
});

describe("ProgramDetailPage", () => {
  it("hides the close action when the user lacks programs:close", async () => {
    mocks.getProgram.mockResolvedValue(makeDetail());
    mocks.can.mockImplementation((p: string) => p !== "programs:close");

    renderDetail();

    expect(await screen.findByRole("heading", { name: "Leadership Training 2026" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close program" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("shows KPIs, the provisional note and closes via confirm dialog when permitted", async () => {
    const user = userEvent.setup();
    mocks.getProgram.mockResolvedValue(makeDetail());
    mocks.closeProgram.mockResolvedValue(makeProgram({ status: "closed" }));

    renderDetail();

    expect(await screen.findByText("Counted sessions")).toBeInTheDocument();
    expect(screen.getByText("Participants")).toBeInTheDocument();
    expect(screen.getByText("Eligible")).toBeInTheDocument();
    expect(screen.getByText("At risk")).toBeInTheDocument();
    expect(screen.getByText(/provisional while the program is open/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close program" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/eligibility percentages will become final/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Close program" }));

    await waitFor(() => expect(mocks.closeProgram).toHaveBeenCalledWith("prog_lead"));
    await waitFor(() => expect(mocks.getProgram).toHaveBeenCalledTimes(2));
  });
});
