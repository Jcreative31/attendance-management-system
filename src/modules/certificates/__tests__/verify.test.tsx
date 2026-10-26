import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { VerifyPage } from "../pages/VerifyPage";

const mocks = vi.hoisted(() => ({
  verifyCertificate: vi.fn(),
}));

vi.mock("@/modules/certificates/api", () => mocks);

function renderVerify() {
  return render(
    <MemoryRouter>
      <VerifyPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("VerifyPage", () => {
  it("shows the valid result for a resolved verification", async () => {
    const user = userEvent.setup();
    mocks.verifyCertificate.mockResolvedValue({
      valid: true,
      full_name: "Amina Rahman",
      program_name: "Leadership Training 2026",
      issued_at: "2026-10-26T10:00:00.000Z",
    });

    renderVerify();
    await user.type(screen.getByLabelText("Verification code"), "MYC-0001-AB12");
    await user.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByText("Valid certificate")).toBeInTheDocument();
    expect(screen.getByText(/Amina Rahman — Leadership Training 2026/)).toBeInTheDocument();
    expect(mocks.verifyCertificate).toHaveBeenCalledWith("MYC-0001-AB12");
  });

  it("shows “No certificate matches” for an invalid code", async () => {
    const user = userEvent.setup();
    mocks.verifyCertificate.mockResolvedValue({ valid: false });

    renderVerify();
    await user.type(screen.getByLabelText("Verification code"), "NOPE-0000");
    await user.click(screen.getByRole("button", { name: "Verify" }));

    expect(await screen.findByText(/No certificate matches/)).toBeInTheDocument();
    expect(screen.queryByText("Valid certificate")).not.toBeInTheDocument();
  });
});
