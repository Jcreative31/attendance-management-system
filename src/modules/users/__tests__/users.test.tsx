import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { toast } from "sonner";
import type { User } from "@/types/domain";
import { UsersPage } from "../pages/UsersPage";

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  can: vi.fn((permission: string): boolean => permission.length > 0),
}));

vi.mock("@/modules/users/api", () => ({
  listUsers: mocks.listUsers,
  createUser: mocks.createUser,
  updateUser: mocks.updateUser,
  deleteUser: mocks.deleteUser,
}));

vi.mock("@/hooks/usePermission", () => ({
  usePermission: () => ({ can: mocks.can, permissions: [] as string[] }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

function makeUser(over: Partial<User> = {}): User {
  return {
    id: "u_admin",
    name: "Admin",
    email: "admin@demo.local",
    role: "admin",
    permissions: ["*"],
    ...over,
  };
}

function page(items: User[]) {
  return { items, page: 1, page_size: 20, total: items.length };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <UsersPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.can.mockImplementation(() => true);
});

describe("UsersPage", () => {
  it("renders users with role badges and permission counts", async () => {
    mocks.listUsers.mockResolvedValue(
      page([
        makeUser(),
        makeUser({
          id: "u_organizer",
          name: "Olive Organizer",
          email: "organizer@demo.local",
          role: "organizer",
          permissions: ["programs:read", "sessions:read", "reports:read"],
        }),
      ])
    );

    renderPage();

    expect(await screen.findByText("Admin")).toBeInTheDocument();
    expect(screen.getByText("admin@demo.local")).toBeInTheDocument();
    expect(screen.getByText("Administrator")).toBeInTheDocument();
    expect(screen.getByText("Olive Organizer")).toBeInTheDocument();
    expect(screen.getByText("Organizer")).toBeInTheDocument();
    expect(screen.getByText("All")).toBeInTheDocument(); // admin permission count
    expect(screen.getByText("3")).toBeInTheDocument(); // organizer permission count
    expect(mocks.listUsers).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it("validates the create form on empty name and email", async () => {
    const user = userEvent.setup();
    mocks.listUsers.mockResolvedValue(page([makeUser()]));

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Add user" }));
    await user.click(screen.getByRole("button", { name: "Create user" }));

    expect(await screen.findByText("Name must be at least 2 characters")).toBeInTheDocument();
    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("deletes a user after the destructive confirmation", async () => {
    const user = userEvent.setup();
    mocks.listUsers.mockResolvedValue(
      page([makeUser({ id: "u_viewer", name: "Vic Viewer", email: "viewer@demo.local", role: "viewer", permissions: [] })])
    );
    mocks.deleteUser.mockResolvedValue({ ok: true });

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Delete Vic Viewer" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/viewer@demo\.local/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalledWith("u_viewer"));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenCalledTimes(2)); // initial load + refetch
  });

  it("hides the delete action without users:delete", async () => {
    mocks.can.mockImplementation((p: string) => p !== "users:delete");
    mocks.listUsers.mockResolvedValue(page([makeUser({ id: "u_viewer", name: "Vic Viewer", role: "viewer", permissions: [] })]));

    renderPage();

    expect(await screen.findByText("Vic Viewer")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete Vic Viewer" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Vic Viewer" })).toBeInTheDocument();
  });

  it("refuses to delete the last administrator", async () => {
    const user = userEvent.setup();
    mocks.listUsers.mockResolvedValue(page([makeUser()]));

    renderPage();
    await user.click(await screen.findByRole("button", { name: "Delete Admin" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));

    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(mocks.deleteUser).not.toHaveBeenCalled();
  });
});
