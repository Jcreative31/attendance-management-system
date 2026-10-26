import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Paginated } from "@/types/api";
import type { Program, Session } from "@/types/domain";
import { DashboardPage } from "../pages/DashboardPage";
import type { DashboardSummary } from "../types";

// Hoisted so the vi.mock factories below can reference it (factories run early).
const mocks = vi.hoisted(() => ({
  getSummary: vi.fn(),
  listSessions: vi.fn(),
  listOpenPrograms: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
}));

vi.mock("../api", () => ({
  getSummary: mocks.getSummary,
  listSessions: mocks.listSessions,
  listOpenPrograms: mocks.listOpenPrograms,
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

const summary: DashboardSummary = {
  active_programs: 3,
  today_sessions: 2,
  scans_today: 41,
  eligible_participants: 128,
  at_risk_participants: 17,
  open_sessions: 1,
};

function page<T>(items: T[]): Paginated<T> {
  return { items, page: 1, page_size: 50, total: items.length };
}

/** ISO datetimes relative to "now" so isToday() stays stable inside the test. */
function isoIn(offsetMs: number): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

function makeSession(over: Partial<Session> = {}): Session {
  return {
    id: "sess_1",
    program_id: "prog_1",
    program_name: "Leadership Training 2026",
    title: "Session 13: Capstone",
    venue: "Main Hall",
    starts_at: isoIn(0),
    ends_at: isoIn(2 * 60 * 60 * 1000),
    late_after: null,
    counts_toward_total: true,
    status: "open",
    scanned_count: 12,
    enrolled_count: 30,
    created_by: "Admin",
    created_at: isoIn(-86_400_000),
    ...over,
  };
}

function makeProgram(over: Partial<Program> = {}): Program {
  return {
    id: "prog_1",
    name: "Leadership Training 2026",
    description: null,
    start_date: "2026-10-01",
    end_date: "2026-10-31",
    threshold_percent: 95,
    status: "open",
    session_count: 13,
    participant_count: 64,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
    ...over,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>
  );
}

/** Asserts a KPI tile by pairing its label with the value above it ("Today's sessions" is also a card title). */
function expectKpi(label: string, value: string) {
  const labelEl = screen.getByText(label, { selector: "div.text-xs" });
  expect(labelEl.previousElementSibling).toHaveTextContent(value);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation((permission: string) => permission.length > 0);
  mocks.getSummary.mockResolvedValue(summary);
  mocks.listSessions.mockResolvedValue(page([] as Session[]));
  mocks.listOpenPrograms.mockResolvedValue(page([] as Program[]));
});

describe("DashboardPage KPIs", () => {
  it("renders the summary values in the KPI cards", async () => {
    renderPage();

    expect(await screen.findByText("Active programs")).toBeInTheDocument();
    expectKpi("Active programs", "3");
    expectKpi("Today's sessions", "2");
    expectKpi("Scans today", "41");
    expectKpi("Eligible now", "128");
    expect(screen.getByText("open programs")).toBeInTheDocument(); // KPI hint
    expectKpi("At risk", "17");

    expect(mocks.getSummary).toHaveBeenCalledTimes(1);
    expect(mocks.listSessions).toHaveBeenCalledTimes(1);
    expect(mocks.listOpenPrograms).toHaveBeenCalledTimes(1);
  });
});

describe("Today's sessions card", () => {
  it("lists the sessions starting today with a link to the session page", async () => {
    mocks.listSessions.mockResolvedValue(page([makeSession()]));

    renderPage();

    expect(await screen.findByText("Session 13: Capstone")).toBeInTheDocument();
    expect(screen.getByText(/Leadership Training 2026/)).toBeInTheDocument();
    expect(screen.getByText("12 / 30")).toBeInTheDocument(); // scanned / enrolled
    expect(screen.getByText("Open")).toBeInTheDocument(); // SessionStatusBadge

    const link = screen.getByRole("link", { name: /Session 13: Capstone/ });
    expect(link).toHaveAttribute("href", "/sessions/sess_1");
  });

  it("shows the empty state when no session starts today", async () => {
    // A session on another date must not appear in today's list.
    mocks.listSessions.mockResolvedValue(
      page([makeSession({ id: "sess_other", starts_at: isoIn(86_400_000), ends_at: isoIn(90_000_000) })])
    );

    renderPage();

    expect(await screen.findByText("No sessions scheduled today")).toBeInTheDocument();
    expect(screen.queryByText("Session 13: Capstone")).not.toBeInTheDocument();
  });
});

describe("Open programs card", () => {
  it("lists open programs with a link to the program page", async () => {
    mocks.listOpenPrograms.mockResolvedValue(page([makeProgram()]));

    renderPage();

    expect(await screen.findByText("Leadership Training 2026")).toBeInTheDocument();
    expect(screen.getByText(/Threshold 95%/)).toBeInTheDocument();
    expect(screen.getByText("64 participants")).toBeInTheDocument();

    const link = screen.getByRole("link", { name: /Leadership Training 2026/ });
    expect(link).toHaveAttribute("href", "/programs/prog_1");
  });
});

describe("Error state", () => {
  it("shows the error with a Retry button that refetches the summary", async () => {
    const user = userEvent.setup();
    mocks.getSummary.mockRejectedValueOnce(new Error("Summary unavailable"));

    renderPage();

    expect(await screen.findByText("Summary unavailable")).toBeInTheDocument();
    expect(mocks.getSummary).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText("Active programs")).toBeInTheDocument();
    expect(mocks.getSummary).toHaveBeenCalledTimes(2);
  });
});
