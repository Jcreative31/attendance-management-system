import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role } from "@/types/domain";
import { RolesPage } from "../pages/RolesPage";

const mocks = vi.hoisted(() => ({
  listRoles: vi.fn(),
}));

vi.mock("@/modules/roles/api", () => ({
  listRoles: mocks.listRoles,
}));

function makeRole(over: Partial<Role> = {}): Role {
  return {
    id: "role_viewer",
    name: "viewer",
    label: "Viewer",
    permissions: ["dashboard:read", "programs:read", "sessions:read", "attendance:read", "reports:read"],
    ...over,
  };
}

const SEED_ROLES: Role[] = [
  makeRole({ id: "role_admin", name: "admin", label: "Administrator", permissions: ["*"] }),
  makeRole({
    id: "role_organizer",
    name: "organizer",
    label: "Organizer",
    permissions: [
      "dashboard:read",
      "programs:read",
      "programs:create",
      "programs:update",
      "sessions:read",
      "sessions:create",
      "sessions:open",
      "participants:read",
      "participants:import",
      "certificates:issue",
      "reports:export",
    ],
  }),
  makeRole({
    id: "role_scanner",
    name: "scanner",
    label: "Scanner / Staff",
    permissions: ["dashboard:read", "sessions:read", "participants:read", "attendance:read", "attendance:staff-scan"],
  }),
  makeRole(),
];

beforeEach(() => {
  vi.clearAllMocks();
});

describe("RolesPage", () => {
  it("renders every role with its permission count", async () => {
    mocks.listRoles.mockResolvedValue({ items: SEED_ROLES, page: 1, page_size: 50, total: 3 });

    render(<RolesPage />);

    expect(await screen.findByText("Administrator")).toBeInTheDocument();
    expect(screen.getByText("Organizer")).toBeInTheDocument();
    expect(screen.getByText("Scanner / Staff")).toBeInTheDocument();
    expect(screen.getByText("Viewer")).toBeInTheDocument();

    expect(screen.getByText("admin · All permissions")).toBeInTheDocument();
    expect(screen.getByText("organizer · 11 permissions")).toBeInTheDocument();
    expect(screen.getByText("viewer · 5 permissions")).toBeInTheDocument();
    expect(mocks.listRoles).toHaveBeenCalledTimes(1);
  });

  it("shows permissions grouped by module prefix when expanded", async () => {
    const user = userEvent.setup();
    mocks.listRoles.mockResolvedValue({ items: SEED_ROLES, page: 1, page_size: 50, total: 3 });

    render(<RolesPage />);
    await user.click(await screen.findByRole("button", { name: "Show Organizer permissions" }));

    // Group headers (module prefixes) appear in the expanded area…
    expect(screen.getByText("programs")).toBeInTheDocument();
    expect(screen.getByText("sessions")).toBeInTheDocument();
    expect(screen.getByText("participants")).toBeInTheDocument();
    // …and badges show the action part of each permission.
    expect(screen.getAllByText("read").length).toBeGreaterThan(1);
    expect(screen.getByText("import")).toBeInTheDocument();
    expect(screen.getByText("issue")).toBeInTheDocument();
    expect(screen.getByText("export")).toBeInTheDocument();
  });
});
