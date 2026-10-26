import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AttendancePage } from "../pages/AttendancePage";
import { correctAttendance, listAttendance, listSessions } from "../api";
import type { AttendanceRecord, Session } from "@/types/domain";
import type { Paginated } from "@/types/api";

// Hoisted so the vi.mock factories below can reference it (factories run early).
const mockCan = vi.hoisted(() => vi.fn((_p: string) => true));

vi.mock("../api", () => ({
  listAttendance: vi.fn(),
  listSessions: vi.fn(),
  listParticipantHistory: vi.fn(),
  correctAttendance: vi.fn(),
  staffScan: vi.fn(),
  identifyDemo: vi.fn(),
  getDemoParticipant: vi.fn(),
  listParticipants: vi.fn(),
  listOpenSessions: vi.fn(),
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mockCan, permissions: [] as string[] }),
}));

const listAttendanceMock = vi.mocked(listAttendance);
const listSessionsMock = vi.mocked(listSessions);
const correctAttendanceMock = vi.mocked(correctAttendance);

const record: AttendanceRecord = {
  id: "a1",
  session_id: "sess1",
  session_title: "Session 13: Capstone",
  program_id: "prog1",
  participant_id: "p1",
  participant_code: "P-0001",
  participant_name: "Maria Santos",
  scanned_at: "2026-10-26T09:05:00.000Z",
  method: "qr",
  late: false,
  correction_reason: null,
  recorded_by: "Sam Scanner",
};

const session: Session = {
  id: "sess1",
  program_id: "prog1",
  program_name: "Leadership Training 2026",
  title: "Session 13: Capstone",
  venue: "Main Hall",
  starts_at: "2026-10-26T09:00:00.000Z",
  ends_at: "2026-10-26T12:00:00.000Z",
  late_after: null,
  counts_toward_total: true,
  status: "open",
  scanned_count: 1,
  enrolled_count: 10,
  created_by: "Admin",
  created_at: "2026-10-01T00:00:00.000Z",
};

function page(items: AttendanceRecord[]): Paginated<AttendanceRecord> {
  return { items, page: 1, page_size: 20, total: items.length };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCan.mockReturnValue(true);
  listSessionsMock.mockResolvedValue({ items: [session], page: 1, page_size: 100, total: 1 });
  listAttendanceMock.mockResolvedValue(page([record]));
});

function renderPage() {
  return render(
    <MemoryRouter>
      <AttendancePage />
    </MemoryRouter>
  );
}

describe("AttendancePage", () => {
  it("renders attendance rows from the server page", async () => {
    renderPage();

    expect(await screen.findByText("Maria Santos")).toBeInTheDocument();
    expect(screen.getByText("P-0001")).toBeInTheDocument();
    expect(screen.getByText("Session 13: Capstone")).toBeInTheDocument();
    expect(screen.getByText("Sam Scanner")).toBeInTheDocument();
    // server-side pagination params are forwarded
    expect(listAttendanceMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, page_size: 20 })
    );
  });

  it("blocks an empty reason and submits a valid one", async () => {
    const user = userEvent.setup();
    correctAttendanceMock.mockResolvedValue({ ...record, method: "manual", correction_reason: "why" });
    renderPage();

    await user.click(await screen.findByRole("button", { name: /correct/i }));

    // submit with an empty reason — zod blocks it
    await user.click(screen.getByRole("button", { name: /save correction/i }));
    expect(
      await screen.findByText("Give a reason of at least 5 characters.")
    ).toBeInTheDocument();
    expect(correctAttendanceMock).not.toHaveBeenCalled();

    // a valid reason goes through
    const textarea = screen.getByLabelText("Correction reason");
    await user.type(textarea, "Scanner failed, verified on paper list");
    await user.click(screen.getByRole("button", { name: /save correction/i }));

    await waitFor(() =>
      expect(correctAttendanceMock).toHaveBeenCalledWith(
        "a1",
        "Scanner failed, verified on paper list"
      )
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("hides the staff scan action without attendance:staff-scan permission", async () => {
    mockCan.mockImplementation((p: string) => p === "attendance:read" || p === "attendance:correct");
    renderPage();

    await screen.findByText("Maria Santos");
    expect(screen.queryByRole("link", { name: /staff scan/i })).not.toBeInTheDocument();
    // phone scan stays available to every reader
    expect(screen.getByRole("link", { name: /scan \(phone\)/i })).toBeInTheDocument();
  });

  it("hides the Correct action without attendance:correct permission", async () => {
    mockCan.mockImplementation((p: string) => p === "attendance:read");
    renderPage();

    await screen.findByText("Maria Santos");
    expect(screen.queryByRole("button", { name: /correct/i })).not.toBeInTheDocument();
  });
});
