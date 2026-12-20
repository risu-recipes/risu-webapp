import type { AdminUser } from "@risu/shared/admin";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Users } from "./users";

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  setUserRole: vi.fn(),
  banUser: vi.fn(),
  unbanUser: vi.fn(),
  deleteUser: vi.fn(),
  createResetLink: vi.fn(),
  logOutUserEverywhere: vi.fn(),
  markEmailVerified: vi.fn(),
  turnOffUserTwoFactor: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  emailEnabled: false,
}));

vi.mock("../../../api/admin", () => ({
  listUsers: mocks.listUsers,
  setUserRole: mocks.setUserRole,
  banUser: mocks.banUser,
  unbanUser: mocks.unbanUser,
  deleteUser: mocks.deleteUser,
  createResetLink: mocks.createResetLink,
  logOutUserEverywhere: mocks.logOutUserEverywhere,
  markEmailVerified: mocks.markEmailVerified,
  turnOffUserTwoFactor: mocks.turnOffUserTwoFactor,
}));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: { passwordLogin: true, emailEnabled: mocks.emailEnabled } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const user = (overrides: Partial<AdminUser>): AdminUser => ({
  id: "u1",
  email: "leo@example.com",
  name: "Leo",
  username: "leo",
  displayName: null,
  emailVerified: true,
  twoFactorEnabled: false,
  role: "user",
  banned: false,
  banReason: null,
  banExpires: null,
  createdAt: new Date(2026, 2, 3, 12).toISOString(),
  recipeCount: 31,
  ...overrides,
});

const page = (items: AdminUser[], total = items.length) => ({ items, total, page: 1, pageSize: 25 });

const renderUsers = () =>
  render(
    <MemoryRouter>
      <Users />
    </MemoryRouter>
  );

describe("users", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.emailEnabled = false;
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listUsers.mockResolvedValue(
      page([
        user({ id: "admin-1", name: "Ada", email: "ada@example.com", role: "admin" }),
        user({}),
        user({ id: "u2", name: "Mia", email: "mia@example.com", banned: true, banExpires: new Date(2027, 0, 12, 12).toISOString(), banReason: "spam" }),
      ])
    );
    for (const mock of [mocks.setUserRole, mocks.banUser, mocks.unbanUser, mocks.deleteUser, mocks.logOutUserEverywhere]) mock.mockResolvedValue({});
  });

  it("lists the users with role, username, recipe count and suspension", async () => {
    renderUsers();
    expect(await screen.findByRole("option", { name: /Leo/ })).toBeTruthy();
    expect(screen.getByRole("option", { name: /Leo/ }).textContent).toContain("@leo · leo@example.com");
    expect(screen.getByRole("option", { name: /Ada/ }).textContent).toContain("Admin");
    expect(screen.getByRole("option", { name: /Ada/ }).textContent).toContain("You");
    expect(screen.getByRole("option", { name: /Leo/ }).textContent).toContain("31 recipes");
    expect(screen.getByRole("option", { name: /Mia/ }).textContent).toContain("Suspended until 12 Jan 2027");
    expect(screen.getByText("Private recipes stay private: you only see counts.")).toBeTruthy();
  });

  it("says when nobody matches", async () => {
    mocks.listUsers.mockResolvedValue(page([]));
    renderUsers();
    expect(await screen.findByText("No users found")).toBeTruthy();
  });

  it("pages through the list", async () => {
    mocks.listUsers.mockResolvedValue(page([user({})], 60));
    renderUsers();
    expect(await screen.findByText("Page 1 of 3")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: undefined, page: 2, pageSize: 25 }));
  });

  it("opens a user and changes the role", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    expect(await screen.findByText(/joined 3 Mar 2026/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Admin" }));
    await waitFor(() => expect(mocks.setUserRole).toHaveBeenCalledWith("u1", "admin"));
    await waitFor(() => expect(mocks.listUsers).toHaveBeenCalledTimes(2));
  });

  it("suspends a user with a reason", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    fireEvent.change(await screen.findByLabelText("Reason (shown to Leo)"), { target: { value: "spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Suspend Leo" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Suspend Leo?" });
    expect(mocks.banUser).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(mocks.banUser).toHaveBeenCalled());
    const [id, body] = mocks.banUser.mock.calls[0];
    expect(id).toBe("u1");
    expect(body.reason).toBe("spam");
    expect(body.expiresAt).toBeTruthy();
  });

  it("shows the sheet instead of a stacked dialog, and brings it back with the typed reason when a confirmation is cancelled", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    fireEvent.change(await screen.findByLabelText("Reason (shown to Leo)"), { target: { value: "spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Suspend Leo" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Suspend Leo?" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("dialog", { name: "Leo" })).toBeTruthy();
    expect((screen.getByLabelText("Reason (shown to Leo)") as HTMLInputElement).value).toBe("spam");
    expect(mocks.banUser).not.toHaveBeenCalled();
  });

  it("lifts the suspension of a suspended user", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Mia/ }));
    expect(await screen.findByText(/Reason: spam/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lift suspension" }));
    await waitFor(() => expect(mocks.unbanUser).toHaveBeenCalledWith("u2"));
  });

  it("mails the reset link when email is set up and only says it was sent", async () => {
    mocks.emailEnabled = true;
    mocks.createResetLink.mockResolvedValue({ link: null, expiresAt: new Date(2027, 0, 1, 12).toISOString() });
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    expect(screen.getByText("Mails Leo a link to choose a new password.")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Send link" }));
    expect(await screen.findByText(/^Sent to Leo\. The link works until 1 Jan 2027/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("offers to mark an unconfirmed email as confirmed, and only then", async () => {
    mocks.listUsers.mockResolvedValue({ items: [user({ emailVerified: false })], total: 1, page: 1, pageSize: 50 });
    mocks.markEmailVerified.mockResolvedValue(user({}));
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Mark email as confirmed" }));
    await waitFor(() => expect(mocks.markEmailVerified).toHaveBeenCalledWith("u1"));
  });

  it("shows who has 2FA on, and turns it off for them after a confirmation", async () => {
    mocks.listUsers.mockResolvedValue({ items: [user({ twoFactorEnabled: true }), user({ id: "u3", name: "Noa", username: "noa", email: "noa@example.com" })], total: 2, page: 1, pageSize: 50 });
    mocks.turnOffUserTwoFactor.mockResolvedValue(user({}));
    renderUsers();
    expect(await screen.findAllByText("2FA")).toHaveLength(1);
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Turn off 2FA" }));
    expect(await screen.findByText(/Turn off 2FA for Leo\?/)).toBeTruthy();
    expect(mocks.turnOffUserTwoFactor).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn off 2FA" }));
    await waitFor(() => expect(mocks.turnOffUserTwoFactor).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Two-factor authentication turned off"));
  });

  it("offers no 2FA switch for an account without 2FA", async () => {
    mocks.listUsers.mockResolvedValue({ items: [user({ twoFactorEnabled: false })], total: 1, page: 1, pageSize: 50 });
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    await screen.findByText(/joined/);
    expect(screen.queryByRole("button", { name: "Turn off 2FA" })).toBeNull();
    expect(screen.queryByText("2FA")).toBeNull();
  });

  it("offers no 2FA switch on the admin's own account", async () => {
    mocks.listUsers.mockResolvedValue({ items: [user({ id: "admin-1", name: "Ada", username: "ada", twoFactorEnabled: true })], total: 1, page: 1, pageSize: 50 });
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Ada/ }));
    await screen.findByText(/joined/);
    expect(screen.queryByRole("button", { name: "Turn off 2FA" })).toBeNull();
  });

  it("creates a reset link to copy", async () => {
    mocks.createResetLink.mockResolvedValue({ link: "http://localhost/reset-password/abc", expiresAt: new Date(2027, 0, 1, 12).toISOString() });
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    expect(screen.queryByRole("button", { name: "Mark email as confirmed" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Create link" }));
    expect(await screen.findByText("http://localhost/reset-password/abc")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(screen.getByText(/Valid until 1 Jan 2027/)).toBeTruthy();
  });

  it("logs a user out everywhere and says that it takes their API keys too", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    expect(await screen.findByText(/and revokes their API keys/)).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Log out everywhere" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Log out Leo everywhere?" });
    expect(mocks.logOutUserEverywhere).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Log out everywhere" }));
    await waitFor(() => expect(mocks.logOutUserEverywhere).toHaveBeenCalledWith("u1"));
    expect(await screen.findByRole("dialog", { name: "Leo" })).toBeTruthy();
  });

  it("deletes a user only after the email is typed", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    expect(screen.getAllByText(/Leo's private recipes are deleted/).length).toBeGreaterThan(0);
    fireEvent.click(await screen.findByRole("button", { name: "Delete Leo" }));
    const confirm = await screen.findByRole("button", { name: "Delete" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByLabelText("Confirmation"), { target: { value: "leo@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalledWith("u1"));
  });

  it("gives the own account no suspend or delete", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Ada/ }));
    expect(await screen.findByText(/This is your own account/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Suspend/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete Ada/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Log out everywhere" })).toBeNull();
  });

  it("keeps the sheet open while a search reloads the list", async () => {
    renderUsers();
    fireEvent.click(await screen.findByRole("option", { name: /Leo/ }));
    const reason = await screen.findByLabelText("Reason (shown to Leo)");
    fireEvent.change(reason, { target: { value: "spam" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Search by name, username or email", hidden: true }), { target: { value: "leo" } });
    await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith({ q: "leo", page: 1, pageSize: 25 }));
    expect(screen.getByLabelText("Reason (shown to Leo)")).toHaveProperty("value", "spam");
  });

  it("offers to try again when loading failed", async () => {
    mocks.listUsers.mockRejectedValueOnce(new Error("offline"));
    renderUsers();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("option", { name: /Leo/ })).toBeTruthy();
  });
});
