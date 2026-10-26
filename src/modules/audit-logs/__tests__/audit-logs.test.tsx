import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { AuditEvent } from "@/types/domain";
import { AuditLogsPage } from "../pages/AuditLogsPage";

// jsdom lacks these; Radix Select needs them.
beforeAll(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => false;
  Element.prototype.scrollIntoView = () => {};
});

const mocks = vi.hoisted(() => ({
  listAuditEvents: vi.fn(),
}));

vi.mock("@/modules/audit-logs/api", () => ({
  listAuditEvents: mocks.listAuditEvents,
}));

function makeEvent(over: Partial<AuditEvent> = {}): AuditEvent {
  return {
    id: "ev_1",
    actor: "Admin",
    action: "attendance.scan",
    resource: "session",
    resource_id: "sess_1",
    at: "2026-10-26T09:30:00.000Z",
    detail: "P-001 via qr",
    ...over,
  };
}

function page(items: AuditEvent[]) {
  return { items, page: 1, page_size: 20, total: items.length };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuditLogsPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("AuditLogsPage", () => {
  it("renders audit rows with actor, action, resource and detail", async () => {
    mocks.listAuditEvents.mockResolvedValue(
      page([
        makeEvent(),
        makeEvent({
          id: "ev_2",
          actor: "Olive Organizer",
          action: "settings.update",
          resource: "settings",
          resource_id: null,
          detail: '{"qr_rotation_seconds":60}',
        }),
      ])
    );

    renderPage();

    expect(await screen.findByText("attendance.scan")).toBeInTheDocument();
    expect(screen.getByText("settings.update")).toBeInTheDocument();
    expect(screen.getByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("Olive Organizer")).toBeInTheDocument();
    expect(screen.getByText("sess_1")).toBeInTheDocument();
    expect(screen.getByText("P-001 via qr")).toBeInTheDocument();
    expect(mocks.listAuditEvents).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it("passes the selected action prefix as a server-side param", async () => {
    const user = userEvent.setup();
    mocks.listAuditEvents.mockResolvedValue(page([] as AuditEvent[]));

    renderPage();
    await screen.findByText("No audit events found.");

    await user.click(screen.getByRole("combobox", { name: "Filter by action" }));
    await user.click(await screen.findByRole("option", { name: "Attendance" }));

    await waitFor(() =>
      expect(mocks.listAuditEvents).toHaveBeenCalledWith(expect.objectContaining({ action: "attendance" }))
    );
  });

  it("opens a dialog with the full event on row click", async () => {
    const user = userEvent.setup();
    mocks.listAuditEvents.mockResolvedValue(page([makeEvent()]));

    renderPage();
    await user.click(await screen.findByText("attendance.scan"));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Admin");
    expect(dialog).toHaveTextContent("sess_1");
    expect(dialog).toHaveTextContent("P-001 via qr");
  });
});
