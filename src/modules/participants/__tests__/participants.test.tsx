import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Paginated } from "@/types/api";
import type { AttendanceRecord, JobStatus as Job, Participant, ParticipantDetail } from "@/types/domain";
import { ParticipantsPage } from "../pages/ParticipantsPage";
import { ParticipantDetailPage } from "../pages/ParticipantDetailPage";

// jsdom lacks these; Radix Select needs them.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});

const mocks = vi.hoisted(() => ({
  listParticipants: vi.fn(),
  getParticipant: vi.fn(),
  createParticipant: vi.fn(),
  updateParticipant: vi.fn(),
  importParticipants: vi.fn(),
  getImportJob: vi.fn(),
  listPrograms: vi.fn(),
  listParticipantAttendance: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
}));

vi.mock("@/modules/participants/api", () => ({
  listParticipants: mocks.listParticipants,
  getParticipant: mocks.getParticipant,
  createParticipant: mocks.createParticipant,
  updateParticipant: mocks.updateParticipant,
  importParticipants: mocks.importParticipants,
  getImportJob: mocks.getImportJob,
  listPrograms: mocks.listPrograms,
  listParticipantAttendance: mocks.listParticipantAttendance,
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

function page<T>(items: T[]): Paginated<T> {
  return { items, page: 1, page_size: 20, total: items.length };
}

function makeParticipant(over: Partial<Participant> = {}): Participant {
  return {
    id: "p_1",
    participant_code: "P-0001",
    full_name: "Ayaan Rahman",
    email: "ay***@x.com", // masked server-side for non-reveal viewers
    phone: "****1234",
    organization: "MYC",
    program_ids: ["prog_lead"],
    created_at: "2026-01-02T00:00:00.000Z",
    ...over,
  };
}

function makeDetail(over: Partial<ParticipantDetail> = {}): ParticipantDetail {
  return {
    ...makeParticipant(),
    attendance: [
      {
        participant_id: "p_1",
        program_id: "prog_lead",
        program_name: "Leadership Training 2026",
        counted_sessions: 20,
        attended: 19,
        percent: 95,
        status: "on_track",
        threshold_percent: 95,
      },
    ],
    ...over,
  };
}

function makeJob(over: Partial<Job> = {}): Job {
  return { id: "job_1", status: "completed", total: 3, processed: 3, errors: [], ...over };
}

function renderList() {
  return render(
    <MemoryRouter>
      <ParticipantsPage />
    </MemoryRouter>
  );
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={["/participants/p_1"]}>
      <Routes>
        <Route path="/participants/:id" element={<ParticipantDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation(() => true);
  mocks.listPrograms.mockResolvedValue(page([{ id: "prog_lead", name: "Leadership Training 2026" }]));
  mocks.listParticipantAttendance.mockResolvedValue(page([] as AttendanceRecord[]));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ParticipantsPage", () => {
  it("renders participant rows from the server-paginated list", async () => {
    mocks.listParticipants.mockResolvedValue(
      page([
        makeParticipant(),
        makeParticipant({
          id: "p_2",
          participant_code: "P-0002",
          full_name: "Bianca Cruz",
          email: "bi***@x.com",
          phone: "****5678",
        }),
      ])
    );

    renderList();

    expect(await screen.findByText("Ayaan Rahman")).toBeInTheDocument();
    expect(screen.getByText("Bianca Cruz")).toBeInTheDocument();
    expect(screen.getByText("P-0001")).toBeInTheDocument();
    expect(screen.getByText("ay***@x.com")).toBeInTheDocument();
    expect(mocks.listParticipants).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it("shows the empty message when the server returns no rows", async () => {
    mocks.listParticipants.mockResolvedValue(page([] as Participant[]));

    renderList();

    expect(await screen.findByText("No participants found.")).toBeInTheDocument();
  });

  it("filters by program server-side via the select", async () => {
    const user = userEvent.setup();
    mocks.listParticipants.mockResolvedValue(page([] as Participant[]));

    renderList();
    await screen.findByText("No participants found.");

    await user.click(screen.getByRole("combobox", { name: "Filter by program" }));
    await user.click(await screen.findByRole("option", { name: "Leadership Training 2026" }));

    await waitFor(() =>
      expect(mocks.listParticipants).toHaveBeenCalledWith(expect.objectContaining({ programId: "prog_lead" }))
    );
  });

  it("validates the create form on empty submit", async () => {
    const user = userEvent.setup();
    mocks.listParticipants.mockResolvedValue(page([makeParticipant()]));

    renderList();
    await user.click(await screen.findByRole("button", { name: "Add participant" }));

    await user.click(screen.getByRole("button", { name: "Create participant" }));

    expect(await screen.findByText("Full name must be at least 2 characters")).toBeInTheDocument();
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(mocks.createParticipant).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", async () => {
    const user = userEvent.setup();
    mocks.listParticipants.mockResolvedValue(page([makeParticipant()]));

    renderList();
    await user.click(await screen.findByRole("button", { name: "Add participant" }));

    await user.type(screen.getByLabelText("Full name"), "Test Person");
    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Create participant" }));

    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(mocks.createParticipant).not.toHaveBeenCalled();
  });

  it("creates a valid participant and refetches the list", async () => {
    const user = userEvent.setup();
    mocks.listParticipants.mockResolvedValue(page([makeParticipant()]));
    mocks.createParticipant.mockResolvedValue(makeParticipant({ id: "p_new", full_name: "Test Person" }));

    renderList();
    await user.click(await screen.findByRole("button", { name: "Add participant" }));
    await user.type(screen.getByLabelText("Full name"), "Test Person");
    await user.type(screen.getByLabelText("Email"), "test@example.com");
    await user.click(screen.getByRole("button", { name: "Create participant" }));

    await waitFor(() =>
      expect(mocks.createParticipant).toHaveBeenCalledWith({
        full_name: "Test Person",
        email: "test@example.com",
        phone: undefined,
        organization: undefined,
      })
    );
    await waitFor(() => expect(mocks.listParticipants).toHaveBeenCalledTimes(2));
  });

  it("hides the import and create actions without permission", async () => {
    mocks.can.mockImplementation(() => false);
    mocks.listParticipants.mockResolvedValue(page([] as Participant[]));

    renderList();

    expect(await screen.findByText("No participants found.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Import CSV" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add participant" })).not.toBeInTheDocument();
  });
});

describe("ImportDialog", () => {
  async function openImport(user: ReturnType<typeof userEvent.setup>) {
    renderList();
    await user.click(await screen.findByRole("button", { name: "Import CSV" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("combobox", { name: "Enroll into program" }));
    await user.click(await screen.findByRole("option", { name: "Leadership Training 2026" }));
  }

  it("submits parsed CSV and renders per-row errors from the completed job", async () => {
    const user = userEvent.setup();
    mocks.listParticipants.mockResolvedValue(page([] as Participant[]));
    mocks.importParticipants.mockResolvedValue({ job_id: "job_1" });
    mocks.getImportJob.mockResolvedValue(
      makeJob({ total: 3, processed: 3, errors: [{ row: 2, message: "Missing full_name or email" }] })
    );

    await openImport(user);

    await user.type(
      screen.getByLabelText("CSV data"),
      "full_name,email\nAyaan,a@x.com\nBianca,"
    );
    await user.click(screen.getByRole("button", { name: "Import" }));

    await waitFor(() =>
      expect(mocks.importParticipants).toHaveBeenCalledWith({
        program_id: "prog_lead",
        rows: [
          { full_name: "Ayaan", email: "a@x.com" },
          { full_name: "Bianca", email: "" },
        ],
      })
    );

    // The completed job surfaces row-level errors (first poll lands ~500ms in).
    expect(
      await screen.findByText(/could not be imported/i, {}, { timeout: 3000 })
    ).toBeInTheDocument();
    expect(screen.getByText("Row 2")).toBeInTheDocument();
    expect(screen.getByText("Missing full_name or email")).toBeInTheDocument();
  });
});

describe("ParticipantDetailPage", () => {
  it("shows masked contact values by default and reveals only with permission", async () => {
    mocks.getParticipant.mockResolvedValue(makeDetail());

    renderDetail();

    expect(await screen.findByRole("heading", { name: "Ayaan Rahman" })).toBeInTheDocument();
    expect(screen.getByText("ay***@x.com")).toBeInTheDocument();
    expect(screen.getByText("****1234")).toBeInTheDocument();
    // Reveal is available because the mocked permission allows participants:reveal.
    expect(screen.getByRole("button", { name: /reveal/i })).toBeInTheDocument();
  });

  it("hides the reveal control without participants:reveal", async () => {
    mocks.can.mockImplementation((p: string) => p !== "participants:reveal");
    mocks.getParticipant.mockResolvedValue(makeDetail());

    renderDetail();

    expect(await screen.findByRole("heading", { name: "Ayaan Rahman" })).toBeInTheDocument();
    expect(screen.getByText("ay***@x.com")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /reveal/i })).not.toBeInTheDocument();
  });

  it("renders per-program attendance cards with a provisional eligibility badge", async () => {
    mocks.getParticipant.mockResolvedValue(makeDetail());

    renderDetail();

    expect(await screen.findByText("Leadership Training 2026")).toBeInTheDocument();
    expect(screen.getByText("95%")).toBeInTheDocument();
    // on_track is provisional → badge carries the "prov." suffix.
    expect(screen.getByText(/On track/)).toBeInTheDocument();
    expect(screen.getByText(/prov\./)).toBeInTheDocument();
  });

  it("shows the attendance history when permitted", async () => {
    mocks.getParticipant.mockResolvedValue(makeDetail());
    mocks.listParticipantAttendance.mockResolvedValue(
      page([
        {
          id: "a_1",
          session_id: "s_1",
          session_title: "Orientation",
          program_id: "prog_lead",
          participant_id: "p_1",
          participant_code: "P-0001",
          participant_name: "Ayaan Rahman",
          scanned_at: "2026-01-15T09:30:00.000Z",
          method: "qr",
          late: false,
          correction_reason: null,
          recorded_by: "staff",
        } as AttendanceRecord,
      ])
    );

    renderDetail();

    expect(await screen.findByText("Orientation")).toBeInTheDocument();
    expect(mocks.listParticipantAttendance).toHaveBeenCalledWith("p_1");
  });
});
