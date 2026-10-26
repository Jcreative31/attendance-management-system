import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { AttendanceRecord, Session } from "@/types/domain";
import { SessionsPage } from "../pages/SessionsPage";
import { SessionDetailPage } from "../pages/SessionDetailPage";
import { SessionStatusBadge } from "@/components/shared/StatusBadge";

// Radix Select/Dialog need APIs jsdom does not implement.
beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.setPointerCapture = () => {};
  window.HTMLElement.prototype.releasePointerCapture = () => {};
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  window.ResizeObserver = ResizeObserverStub;
});

const mocks = vi.hoisted(() => ({
  listSessions: vi.fn(),
  getSession: vi.fn(),
  createSession: vi.fn(),
  updateSession: vi.fn(),
  openSession: vi.fn(),
  closeSession: vi.fn(),
  deleteSession: vi.fn(),
  getSessionToken: vi.fn(),
  getScanCount: vi.fn(),
  listPrograms: vi.fn(),
  listRoster: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
}));

vi.mock("@/modules/sessions/api", () => mocks);

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

function makeSession(over: Partial<Session> = {}): Session {
  return {
    id: "sess_1",
    program_id: "prog_lead",
    program_name: "Leadership Training 2026",
    title: "Opening Keynote",
    venue: "Main Hall",
    starts_at: "2026-10-26T09:00:00.000Z",
    ends_at: "2026-10-26T11:00:00.000Z",
    late_after: "2026-10-26T09:15:00.000Z",
    counts_toward_total: true,
    status: "open",
    scanned_count: 3,
    enrolled_count: 10,
    created_by: "Admin",
    created_at: "2026-10-01T00:00:00.000Z",
    ...over,
  };
}

function makeRecord(over: Partial<AttendanceRecord> = {}): AttendanceRecord {
  return {
    id: "a_1",
    session_id: "sess_1",
    session_title: "Opening Keynote",
    program_id: "prog_lead",
    participant_id: "p_1",
    participant_code: "MYC-0001",
    participant_name: "Amina Rahman",
    scanned_at: "2026-10-26T09:02:00.000Z",
    method: "qr",
    late: false,
    correction_reason: null,
    recorded_by: null,
    ...over,
  };
}

const page = <T,>(items: T[], total = items.length) => ({ items, page: 1, page_size: 20, total });

function renderList() {
  return render(
    <MemoryRouter>
      <SessionsPage />
    </MemoryRouter>
  );
}

function renderDetail() {
  return render(
    <MemoryRouter initialEntries={["/sessions/sess_1"]}>
      <Routes>
        <Route path="/sessions/:id" element={<SessionDetailPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation(() => true);
  mocks.listPrograms.mockResolvedValue(
    page([{ id: "prog_lead", name: "Leadership Training 2026" }])
  );
  mocks.listSessions.mockResolvedValue(page([]));
  mocks.listRoster.mockResolvedValue(page([]));
});

describe("SessionsPage", () => {
  it("renders session rows from the server-paginated list", async () => {
    mocks.listSessions.mockResolvedValue(
      page([
        makeSession(),
        makeSession({
          id: "sess_2",
          title: "Workshop: Feedback",
          venue: null,
          status: "draft",
          counts_toward_total: false,
          scanned_count: 0,
        }),
        makeSession({
          id: "sess_3",
          title: "Closing Ceremony",
          venue: "Auditorium B",
          status: "closed",
          scanned_count: 9,
        }),
      ])
    );

    renderList();

    expect(await screen.findByText("Opening Keynote")).toBeInTheDocument();
    expect(screen.getByText("Workshop: Feedback")).toBeInTheDocument();
    expect(screen.getByText("Closing Ceremony")).toBeInTheDocument();
    expect(screen.getByText("Main Hall")).toBeInTheDocument();
    expect(screen.getByText("3 / 10")).toBeInTheDocument();
    // Server-side filtering params are passed through.
    expect(mocks.listSessions).toHaveBeenCalledWith(expect.objectContaining({ page: 1, page_size: 20, status: "all" }));
  });

  it("filters by program and status server-side", async () => {
    const user = userEvent.setup();

    renderList();
    await screen.findByText("No sessions match the current filters.");

    await user.click(screen.getByRole("tab", { name: "Open" }));
    await waitFor(() => expect(mocks.listSessions).toHaveBeenCalledWith(expect.objectContaining({ status: "open" })));

    await user.click(screen.getByRole("combobox", { name: "Filter by program" }));
    await user.click(await screen.findByRole("option", { name: "Leadership Training 2026" }));
    await waitFor(() =>
      expect(mocks.listSessions).toHaveBeenCalledWith(expect.objectContaining({ status: "open", programId: "prog_lead" }))
    );
  });

  it("hides the open/close action when the user lacks sessions:open", async () => {
    mocks.can.mockImplementation((p: string) => p !== "sessions:open");
    mocks.listSessions.mockResolvedValue(page([makeSession({ status: "draft" })]));

    renderList();

    expect(await screen.findByText("Opening Keynote")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Opening Keynote" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Projector view for Opening Keynote" })).not.toBeInTheDocument();
    // Other permitted actions remain.
    expect(screen.getByRole("button", { name: "Edit Opening Keynote" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete Opening Keynote" })).toBeInTheDocument();
  });

  it("hides the create action when the user lacks sessions:create", async () => {
    mocks.can.mockImplementation((p: string) => p !== "sessions:create");

    renderList();
    await screen.findByText("No sessions match the current filters.");

    expect(screen.queryByRole("button", { name: "New session" })).not.toBeInTheDocument();
  });

  it("opens a session via the confirm dialog", async () => {
    const user = userEvent.setup();
    mocks.openSession.mockResolvedValue(makeSession({ status: "open" }));
    mocks.listSessions.mockResolvedValue(page([makeSession({ status: "draft" })]));

    renderList();
    await user.click(await screen.findByRole("button", { name: "Open Opening Keynote" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/scanning becomes available immediately/i)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Open session" }));

    await waitFor(() => expect(mocks.openSession).toHaveBeenCalledWith("sess_1"));
    await waitFor(() => expect(mocks.listSessions).toHaveBeenCalledTimes(2));
  });
});

describe("SessionStatusBadge", () => {
  it("maps every session status to its label", () => {
    const { container } = render(
      <>
        <SessionStatusBadge status="draft" />
        <SessionStatusBadge status="open" />
        <SessionStatusBadge status="closed" />
      </>
    );
    expect(container).toHaveTextContent("Draft");
    expect(container).toHaveTextContent("Open");
    expect(container).toHaveTextContent("Closed");
  });
});

describe("SessionDetailPage", () => {
  it("shows KPIs, the projector link and the roster", async () => {
    mocks.getSession.mockResolvedValue(makeSession());
    mocks.listRoster.mockResolvedValue(page([makeRecord()]));

    renderDetail();

    expect(await screen.findByRole("heading", { name: "Opening Keynote" })).toBeInTheDocument();
    expect(screen.getByText("3 / 10")).toBeInTheDocument();
    expect(screen.getByText("Counts toward total")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open projector view/i })).toHaveAttribute(
      "href",
      "/sessions/sess_1/projector"
    );

    expect(await screen.findByText("Amina Rahman")).toBeInTheDocument();
    expect(screen.getByText("MYC-0001")).toBeInTheDocument();
    expect(screen.getByText("QR scan")).toBeInTheDocument();
    expect(mocks.listRoster).toHaveBeenCalledWith("sess_1", expect.objectContaining({ page: 1 }));
  });

  it("closes an open session via the confirm dialog", async () => {
    const user = userEvent.setup();
    mocks.getSession.mockResolvedValue(makeSession({ status: "open" }));
    mocks.closeSession.mockResolvedValue(makeSession({ status: "closed" }));

    renderDetail();
    await user.click(await screen.findByRole("button", { name: "Close session" }));

    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Close session" }));

    await waitFor(() => expect(mocks.closeSession).toHaveBeenCalledWith("sess_1"));
    await waitFor(() => expect(mocks.getSession).toHaveBeenCalledTimes(2));
  });
});

describe("SessionFormDialog", () => {
  it("validates required fields and shows the recalculation hint on toggle", async () => {
    const user = userEvent.setup();
    mocks.listSessions.mockResolvedValue(page([makeSession()]));

    renderList();
    await user.click(await screen.findByRole("button", { name: "New session" }));
    const dialog = await screen.findByRole("dialog");

    // Submitting empty is rejected client-side.
    await user.click(within(dialog).getByRole("button", { name: "Create session" }));
    expect(await within(dialog).findByText("Title must be at least 2 characters")).toBeInTheDocument();
    expect(mocks.createSession).not.toHaveBeenCalled();

    // Fill a valid session; the default counted=true shows no hint.
    await user.type(within(dialog).getByLabelText("Title"), "Day 2 Keynote");
    fireEvent.change(within(dialog).getByLabelText("Starts"), { target: { value: "2026-10-27T09:00" } });
    fireEvent.change(within(dialog).getByLabelText("Ends"), { target: { value: "2026-10-27T11:00" } });
    expect(within(dialog).queryByText(/recalculates every participant/i)).not.toBeInTheDocument();

    // Toggling counts_toward_total warns that percentages recalculate (audited).
    await user.click(within(dialog).getByLabelText("Counts toward total"));
    expect(within(dialog).getByText(/recalculates every participant/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("combobox", { name: "Program" }));
    await user.click(await screen.findByRole("option", { name: "Leadership Training 2026" }));
    await user.click(within(dialog).getByRole("button", { name: "Create session" }));

    await waitFor(() =>
      expect(mocks.createSession).toHaveBeenCalledWith(
        expect.objectContaining({
          program_id: "prog_lead",
          title: "Day 2 Keynote",
          counts_toward_total: false,
        })
      )
    );
  });

  it("rejects an end before the start", async () => {
    const user = userEvent.setup();
    mocks.listSessions.mockResolvedValue(page([makeSession()]));

    renderList();
    await user.click(await screen.findByRole("button", { name: "New session" }));
    const dialog = await screen.findByRole("dialog");

    await user.type(within(dialog).getByLabelText("Title"), "Bad times");
    fireEvent.change(within(dialog).getByLabelText("Starts"), { target: { value: "2026-10-27T11:00" } });
    fireEvent.change(within(dialog).getByLabelText("Ends"), { target: { value: "2026-10-27T09:00" } });
    await user.click(within(dialog).getByRole("button", { name: "Create session" }));

    expect(await within(dialog).findByText("End must be after start")).toBeInTheDocument();
    expect(mocks.createSession).not.toHaveBeenCalled();
  });
});
