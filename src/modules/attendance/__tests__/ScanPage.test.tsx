import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { ScanPage } from "../pages/ScanPage";
import { scanAttendance, getDemoParticipant, identifyDemo, listParticipants } from "../api";
import type { ScanResult } from "@/types/api";
import type { Participant } from "@/types/domain";

/**
 * The camera lib is mocked: the fake Scanner exposes whatever `onScan`
 * handler ScanPage passed in, so tests can "scan" arbitrary tokens.
 */
const camera = vi.hoisted(() => ({
  onScan: null as ((codes: Array<{ rawValue: string; format: string }>) => void) | null,
}));

vi.mock("@yudiel/react-qr-scanner", () => ({
  Scanner: (props: { onScan: (codes: Array<{ rawValue: string; format: string }>) => void }) => {
    camera.onScan = props.onScan;
    return <div data-testid="camera" />;
  },
}));

vi.mock("../api", () => ({
  scanAttendance: vi.fn(),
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

const scanAttendanceMock = vi.mocked(scanAttendance);
const getDemoParticipantMock = vi.mocked(getDemoParticipant);
const identifyDemoMock = vi.mocked(identifyDemo);
const listParticipantsMock = vi.mocked(listParticipants);

const me: Participant = {
  id: "p1",
  participant_code: "P-0001",
  full_name: "Maria Santos",
  email: "maria.santos@example.org",
  phone: "+10000000000",
  first_name: "Maria",
  middle_name: null,
  last_name: "Santos",
  birthday: "2000-**-**",
  gender: "Female",
  region: "Region 12 - SOCCSKSARGEN",
  province: "South Cotabato",
  municipality: "Koronadal City",
  representation: "Student",
  facebook_url: "",
  organization: null,
  position: null,
  affiliations: null,
  extra: null,
  source: "manual",
  source_timestamp: null,
  program_ids: ["prg-1"],
  created_at: "2026-10-01T08:00:00.000Z",
};

function fireScan(token: string) {
  // The scan handler triggers React state updates — keep act() happy.
  act(() => {
    camera.onScan?.([{ rawValue: token, format: "qr_code" }]);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  camera.onScan = null;
  getDemoParticipantMock.mockResolvedValue(me);
  listParticipantsMock.mockResolvedValue({ items: [], page: 1, page_size: 6, total: 0 });
  identifyDemoMock.mockResolvedValue({ ok: true });
});

function renderScan() {
  return render(
    <MemoryRouter>
      <ScanPage />
    </MemoryRouter>
  );
}

describe("ScanPage", () => {
  it("shows the demo identity picker when nobody is identified", async () => {
    const user = userEvent.setup();
    getDemoParticipantMock.mockResolvedValue(null);
    listParticipantsMock.mockResolvedValue({ items: [me], page: 1, page_size: 6, total: 1 });

    renderScan();

    expect(await screen.findByText("DEMO ONLY")).toBeInTheDocument();
    // camera must NOT start before identification
    expect(screen.queryByTestId("camera")).not.toBeInTheDocument();

    const person = await screen.findByRole("button", { name: /maria santos/i });
    await user.click(person);
    await waitFor(() => expect(identifyDemoMock).toHaveBeenCalledWith("p1"));
    expect(await screen.findByTestId("camera")).toBeInTheDocument();
  });

  it("shows a red failure state for an already-recorded scan", async () => {
    const failure: ScanResult = {
      ok: false,
      reason: "already_recorded",
      message: "You are already recorded for this session.",
    };
    scanAttendanceMock.mockResolvedValue(failure);

    renderScan();
    await screen.findByTestId("camera");

    fireScan("tok-1");
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Not recorded");
    expect(status).toHaveTextContent("You are already recorded for this session.");
    expect(scanAttendanceMock).toHaveBeenCalledWith("tok-1");
    // camera stops while the result is on screen
    expect(screen.queryByTestId("camera")).not.toBeInTheDocument();

    // recent list keeps a local trail (no tokens)
    expect(screen.getByText("Recent scans (this device)")).toBeInTheDocument();
  });

  it("shows a green success state and resumes scanning via Scan again", async () => {
    const user = userEvent.setup();
    scanAttendanceMock.mockResolvedValueOnce({
      ok: false,
      reason: "expired_token",
      message: "This QR code has expired.",
    }).mockResolvedValueOnce({
      ok: true,
      record_id: "a1",
      scanned_at: "2026-10-26T09:05:00.000Z",
      late: false,
    });

    renderScan();
    await screen.findByTestId("camera");

    // first scan fails
    fireScan("tok-expired");
    const failureCard = await screen.findByRole("status");
    expect(failureCard).toHaveTextContent("Not recorded");

    // back to the camera
    await user.click(screen.getByRole("button", { name: /scan again/i }));
    await screen.findByTestId("camera");

    // second scan succeeds
    fireScan("tok-valid");
    const successCard = await screen.findByRole("status");
    expect(successCard).toHaveTextContent("Recorded");
    expect(successCard).toHaveTextContent(new Date("2026-10-26T09:05:00.000Z").toLocaleString());
    expect(screen.queryByTestId("camera")).not.toBeInTheDocument();
  }, 10000);

  it("ignores duplicate submissions of the same token within the dedupe window", async () => {
    scanAttendanceMock.mockResolvedValue({
      ok: true,
      record_id: "a1",
      scanned_at: "2026-10-26T09:05:00.000Z",
      late: false,
    });

    renderScan();
    await screen.findByTestId("camera");

    fireScan("tok-dup");
    await screen.findByRole("status");

    // camera is gone, but even a spurious re-fire of the same token is ignored
    fireScan("tok-dup");
    await waitFor(() => expect(scanAttendanceMock).toHaveBeenCalledTimes(1));
  });
});
