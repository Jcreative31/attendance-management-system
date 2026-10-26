import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AppSettings } from "@/types/domain";
import { SettingsPage } from "../pages/SettingsPage";

const mocks = vi.hoisted(() => ({
  getSettings: vi.fn(),
  updateSettings: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
}));

vi.mock("@/modules/settings/api", () => ({
  getSettings: mocks.getSettings,
  updateSettings: mocks.updateSettings,
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

function makeSettings(over: Partial<AppSettings> = {}): AppSettings {
  return {
    default_threshold_percent: 95,
    qr_rotation_seconds: 60,
    qr_grace_seconds: 15,
    late_rule: "cut_off",
    certificate_template: "MYC Certificate of Participation",
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation(() => true);
  mocks.getSettings.mockResolvedValue(makeSettings());
});

describe("SettingsPage", () => {
  it("prefills the form from GET /settings", async () => {
    render(<SettingsPage />);

    expect(await screen.findByLabelText("Default threshold (%)")).toHaveValue(95);
    expect(screen.getByLabelText("QR rotation (seconds)")).toHaveValue(60);
    expect(screen.getByLabelText("QR grace period (seconds)")).toHaveValue(15);
    expect(screen.getByLabelText("Certificate template")).toHaveValue("MYC Certificate of Participation");
    expect(screen.getByRole("combobox", { name: "Late scans" })).toHaveTextContent("Reject scans after the cut-off");
    expect(mocks.getSettings).toHaveBeenCalledTimes(1);
  });

  it("saves the edited values via PUT", async () => {
    mocks.updateSettings.mockResolvedValue(makeSettings({ default_threshold_percent: 90 }));

    render(<SettingsPage />);
    const threshold = await screen.findByLabelText("Default threshold (%)");
    // userEvent.clear is unreliable on number inputs in jsdom; set the value directly.
    fireEvent.change(threshold, { target: { value: "90" } });
    await userEvent.setup().click(screen.getByRole("button", { name: "Save settings" }));

    await waitFor(() =>
      expect(mocks.updateSettings).toHaveBeenCalledWith({
        default_threshold_percent: 90,
        qr_rotation_seconds: 60,
        qr_grace_seconds: 15,
        late_rule: "cut_off",
        certificate_template: "MYC Certificate of Participation",
      })
    );
  });

  it("renders the form read-only without settings:update", async () => {
    mocks.can.mockImplementation((p: string) => p !== "settings:update");

    render(<SettingsPage />);

    expect(await screen.findByLabelText("Default threshold (%)")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save settings" })).toBeDisabled();
    expect(screen.getByText("Read-only — settings:update required")).toBeInTheDocument();
  });
});
