import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Certificate, Program } from "@/types/domain";
import { CertificatesPage } from "../pages/CertificatesPage";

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
  listCertificates: vi.fn(),
  issueCertificates: vi.fn(),
  revokeCertificate: vi.fn(),
  verifyCertificate: vi.fn(),
  listPrograms: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/modules/certificates/api", () => mocks);

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

function makeCertificate(over: Partial<Certificate> = {}): Certificate {
  return {
    id: "cert_1",
    program_id: "prog_lead",
    program_name: "Leadership Training 2026",
    participant_id: "p_1",
    participant_code: "P-0001",
    participant_name: "Amina Rahman",
    verification_code: "MYC-0001-AB12",
    issued_at: "2026-10-26T10:00:00.000Z",
    issued_by: "Admin",
    revoked_at: null,
    status: "issued",
    ...over,
  };
}

function makeProgram(over: Partial<Program> = {}): Program {
  return {
    id: "prog_lead",
    name: "Leadership Training 2026",
    description: null,
    start_date: "2026-10-01",
    end_date: "2026-10-26",
    threshold_percent: 95,
    status: "closed",
    session_count: 4,
    participant_count: 12,
    created_at: "2026-09-01T00:00:00.000Z",
    updated_at: "2026-10-26T00:00:00.000Z",
    ...over,
  };
}

const page = <T,>(items: T[], total = items.length) => ({ items, page: 1, page_size: 20, total });

function renderPage() {
  return render(
    <MemoryRouter>
      <CertificatesPage />
    </MemoryRouter>
  );
}

async function selectProgram(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole("combobox", { name: "Filter by program" }));
  await user.click(await screen.findByRole("option", { name }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation(() => true);
  mocks.listPrograms.mockResolvedValue(page([makeProgram()]));
  mocks.listCertificates.mockResolvedValue(page([]));
  mocks.issueCertificates.mockResolvedValue({ issued: 0 });
  mocks.revokeCertificate.mockResolvedValue(makeCertificate());
});

describe("CertificatesPage", () => {
  it("renders verification codes from the server-paginated list", async () => {
    mocks.listCertificates.mockResolvedValue(
      page([
        makeCertificate(),
        makeCertificate({
          id: "cert_2",
          participant_id: "p_2",
          participant_code: "P-0002",
          participant_name: "Boris Petrov",
          verification_code: "MYC-0002-CD34",
          status: "revoked",
          revoked_at: "2026-10-26T12:00:00.000Z",
        }),
      ])
    );

    renderPage();

    expect(await screen.findByText("MYC-0001-AB12")).toBeInTheDocument();
    expect(screen.getByText("MYC-0002-CD34")).toBeInTheDocument();
    expect(screen.getByText("Amina Rahman")).toBeInTheDocument();
    expect(screen.getByText("Boris Petrov")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy code MYC-0001-AB12" })).toBeInTheDocument();
    // Status badges, scoped to their rows (the tabs share the same labels).
    const firstRow = screen.getByText("Amina Rahman").closest("tr") as HTMLElement;
    const secondRow = screen.getByText("Boris Petrov").closest("tr") as HTMLElement;
    expect(within(firstRow).getByText("Issued")).toBeInTheDocument();
    expect(within(secondRow).getByText("Revoked")).toBeInTheDocument();
    // Server-side pagination/filtering params are passed through.
    expect(mocks.listCertificates).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, page_size: 20, status: "all" })
    );
    expect(mocks.listPrograms).toHaveBeenCalledWith({ page: 1, page_size: 100 });
  });

  it("filters by status server-side", async () => {
    const user = userEvent.setup();

    renderPage();
    await screen.findByText("No certificates match the current filters.");

    await user.click(screen.getByRole("tab", { name: "Revoked" }));
    await waitFor(() =>
      expect(mocks.listCertificates).toHaveBeenCalledWith(expect.objectContaining({ status: "revoked" }))
    );
  });

  it("hides the issue action and shows the note while the selected program is open", async () => {
    const user = userEvent.setup();
    mocks.listPrograms.mockResolvedValue(
      page([makeProgram({ id: "prog_open", name: "Winter Camp", status: "open" })])
    );

    renderPage();
    await screen.findByText("No certificates match the current filters.");
    // No program selected yet → no issue action.
    expect(screen.queryByRole("button", { name: "Issue certificates" })).not.toBeInTheDocument();

    await selectProgram(user, "Winter Camp");

    expect(
      await screen.findByText("Certificates are issued after the program is closed.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Issue certificates" })).not.toBeInTheDocument();
  });

  it("hides the issue action without certificates:issue", async () => {
    const user = userEvent.setup();
    mocks.can.mockImplementation((p: string) => p !== "certificates:issue");

    renderPage();
    await screen.findByText("No certificates match the current filters.");
    await selectProgram(user, "Leadership Training 2026");

    expect(screen.queryByRole("button", { name: "Issue certificates" })).not.toBeInTheDocument();
    // The program is closed, so no "wait for close" note either.
    expect(
      screen.queryByText("Certificates are issued after the program is closed.")
    ).not.toBeInTheDocument();
  });

  it("issues certificates for a closed program after confirmation", async () => {
    const user = userEvent.setup();
    mocks.issueCertificates.mockResolvedValue({ issued: 12 });

    renderPage();
    await screen.findByText("No certificates match the current filters.");
    await selectProgram(user, "Leadership Training 2026");

    const callsBefore = mocks.listCertificates.mock.calls.length;
    await user.click(await screen.findByRole("button", { name: "Issue certificates" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/every eligible participant/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/audited/i)).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Issue certificates" }));

    await waitFor(() => expect(mocks.issueCertificates).toHaveBeenCalledWith("prog_lead"));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith("12 certificates issued"));
    // The table refetches after issuance.
    await waitFor(() =>
      expect(mocks.listCertificates.mock.calls.length).toBeGreaterThan(callsBefore)
    );
  });

  it("requires a reason to revoke, then submits it", async () => {
    const user = userEvent.setup();
    mocks.listCertificates.mockResolvedValue(page([makeCertificate()]));
    mocks.revokeCertificate.mockResolvedValue(
      makeCertificate({ status: "revoked", revoked_at: "2026-10-26T12:00:00.000Z" })
    );

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Revoke certificate for Amina Rahman" }));

    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Revoke certificate" });

    // An empty reason blocks the confirmation.
    expect(confirm).toBeDisabled();

    // Too short: validation message, no API call.
    await user.type(within(dialog).getByLabelText("Reason"), "dup");
    expect(confirm).not.toBeDisabled();
    await user.click(confirm);
    expect(
      await within(dialog).findByText("Reason must be at least 5 characters")
    ).toBeInTheDocument();
    expect(mocks.revokeCertificate).not.toHaveBeenCalled();

    // Long enough → submits with the trimmed reason.
    await user.type(within(dialog).getByLabelText("Reason"), "licate report");
    await user.click(confirm);

    await waitFor(() =>
      expect(mocks.revokeCertificate).toHaveBeenCalledWith("cert_1", "duplicate report")
    );
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith("Certificate revoked"));
    await waitFor(() => expect(mocks.listCertificates).toHaveBeenCalledTimes(2));
  });
});
