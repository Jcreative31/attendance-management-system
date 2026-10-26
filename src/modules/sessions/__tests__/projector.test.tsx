import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "@/lib/api";
import type { Session } from "@/types/domain";
import { ProjectorPage } from "../pages/ProjectorPage";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getSessionToken: vi.fn(),
  getScanCount: vi.fn(),
}));

vi.mock("@/modules/sessions/api", () => ({
  getSession: mocks.getSession,
  getSessionToken: mocks.getSessionToken,
  getScanCount: mocks.getScanCount,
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

/** Lets chained fetches (session → token → count) settle without advancing time. */
async function flush() {
  for (let i = 0; i < 5; i++) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
  }
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function renderProjector() {
  return render(
    <MemoryRouter initialEntries={["/sessions/sess_1/projector"]}>
      <Routes>
        <Route path="/sessions/:id/projector" element={<ProjectorPage />} />
      </Routes>
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

/** Token expiring `seconds` from *now* — computed per call so fake timers work. */
function tokenExpiringIn(seconds: number) {
  return {
    token: "tok-1",
    expires_at: new Date(Date.now() + seconds * 1_000).toISOString(),
    rotation_seconds: 30,
  };
}

describe("ProjectorPage", () => {
  it("shows a big QR with the API token and a countdown", async () => {
    mocks.getSession.mockResolvedValue(makeSession());
    mocks.getSessionToken.mockImplementation(async () => tokenExpiringIn(30));
    mocks.getScanCount.mockResolvedValue({ scanned: 3, total: 10 });

    renderProjector();
    await flush();

    // Session identity is shown; the QR svg renders (the token is only drawn
    // as modules, never printed as text).
    expect(screen.getByRole("heading", { name: "Opening Keynote" })).toBeInTheDocument();
    expect(screen.getByText("Main Hall")).toBeInTheDocument();
    const qr = screen.getByRole("img", { name: "Attendance QR code" });
    expect(qr.tagName.toLowerCase()).toBe("svg");
    expect(qr.querySelector("path, rect")).toBeTruthy();
    expect(screen.queryByText(/tok-1/)).toBeNull();

    // Countdown is derived from expires_at.
    expect(screen.getByText("Refreshes in 30s")).toBeInTheDocument();
  });

  it("requests a fresh token when the countdown reaches zero", async () => {
    mocks.getSession.mockResolvedValue(makeSession());
    mocks.getSessionToken.mockImplementation(async () => tokenExpiringIn(30));
    mocks.getScanCount.mockResolvedValue({ scanned: 0, total: 10 });

    renderProjector();
    await flush();
    expect(mocks.getSessionToken).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Refreshes in 30s")).toBeInTheDocument();

    // Half-way: still the same token, countdown ticks down.
    await advance(10_000);
    expect(screen.getByText("Refreshes in 20s")).toBeInTheDocument();
    expect(mocks.getSessionToken).toHaveBeenCalledTimes(1);

    // Reaching zero triggers exactly one refetch (rotation-based, not faster).
    await advance(20_000);
    expect(mocks.getSessionToken).toHaveBeenCalledTimes(2);
    await flush();
    expect(screen.getByText("Refreshes in 30s")).toBeInTheDocument();
  });

  it("polls the scan count at the rotation interval and updates the counter", async () => {
    mocks.getSession.mockResolvedValue(makeSession());
    mocks.getSessionToken.mockImplementation(async () => tokenExpiringIn(120));
    mocks.getScanCount
      .mockResolvedValueOnce({ scanned: 3, total: 10 })
      .mockResolvedValue({ scanned: 7, total: 10 });

    renderProjector();
    await flush();
    expect(screen.getByText("3 of 10 scanned")).toBeInTheDocument();
    expect(mocks.getScanCount).toHaveBeenCalledTimes(1);

    // Nothing faster than the rotation interval…
    await advance(20_000);
    expect(mocks.getScanCount).toHaveBeenCalledTimes(1);

    // …then the next poll updates the live counter.
    await advance(10_000);
    expect(mocks.getScanCount).toHaveBeenCalledTimes(2);
    expect(screen.getByText("7 of 10 scanned")).toBeInTheDocument();
  });

  it("backs off the scan-count polling on errors and restores on success", async () => {
    mocks.getSession.mockResolvedValue(makeSession());
    mocks.getSessionToken.mockImplementation(async () => tokenExpiringIn(300));
    mocks.getScanCount
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValue({ scanned: 5, total: 10 });

    renderProjector();
    await flush();
    expect(mocks.getScanCount).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Live count unavailable — retrying…")).toBeInTheDocument();

    // Doubled interval: nothing at +30s…
    await advance(30_000);
    expect(mocks.getScanCount).toHaveBeenCalledTimes(1);

    // …retry at +60s succeeds and the counter recovers.
    await advance(30_000);
    expect(mocks.getScanCount).toHaveBeenCalledTimes(2);
    expect(screen.getByText("5 of 10 scanned")).toBeInTheDocument();
  });

  it("shows a clear message and no token request when the session is not open", async () => {
    mocks.getSession.mockResolvedValue(makeSession({ status: "draft" }));

    renderProjector();
    await flush();

    expect(screen.getByText(/not open yet/i)).toBeInTheDocument();
    expect(mocks.getSessionToken).not.toHaveBeenCalled();
    expect(screen.queryByRole("img", { name: "Attendance QR code" })).toBeNull();
  });

  it("handles a 403 from the token endpoint without leaking internals", async () => {
    mocks.getSession.mockResolvedValue(makeSession());
    mocks.getSessionToken.mockRejectedValue(
      new ApiError(403, "forbidden", "Missing permission: sessions:open")
    );
    mocks.getScanCount.mockResolvedValue({ scanned: 0, total: 10 });

    renderProjector();
    await flush();

    expect(screen.getByRole("alert")).toHaveTextContent(/permission/i);
    expect(mocks.getScanCount).not.toHaveBeenCalled();
  });
});
