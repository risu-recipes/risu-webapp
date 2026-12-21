import type { AdminUser } from "@risu/shared/admin";
import type { FC } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../../api/client";
import { UserPage } from "./userPage";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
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
  passwordLogin: true,
}));

vi.mock("../../../../api/admin", () => ({
  getUser: mocks.getUser,
  setUserRole: mocks.setUserRole,
  banUser: mocks.banUser,
  unbanUser: mocks.unbanUser,
  deleteUser: mocks.deleteUser,
  createResetLink: mocks.createResetLink,
  logOutUserEverywhere: mocks.logOutUserEverywhere,
  markEmailVerified: mocks.markEmailVerified,
  turnOffUserTwoFactor: mocks.turnOffUserTwoFactor,
}));
vi.mock("../../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
vi.mock("../../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: { passwordLogin: mocks.passwordLogin, emailEnabled: mocks.emailEnabled } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const user = (overrides: Partial<AdminUser> = {}): AdminUser => ({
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

const Where: FC = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
};

const renderPage = (id = "u1", entries = ["/admin/users?q=leo", `/admin/users/${id}`]) =>
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <Routes>
        <Route path="/admin/users/:id" element={<UserPage />} />
        <Route path="/admin/users" element={<p>The list</p>} />
      </Routes>
      <Where />
    </MemoryRouter>
  );

describe("admin user page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.emailEnabled = false;
    mocks.passwordLogin = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getUser.mockResolvedValue(user());
    for (const mock of [mocks.setUserRole, mocks.banUser, mocks.unbanUser, mocks.deleteUser, mocks.logOutUserEverywhere]) mock.mockResolvedValue({});
  });

  it("shows a skeleton in the shape of the page while it loads", () => {
    mocks.getUser.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByRole("heading", { name: "User" })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the profile block", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Leo" })).toBeTruthy();
    expect(screen.getByText("@leo · leo@example.com")).toBeTruthy();
    expect(screen.getByText("Joined 3 Mar 2026")).toBeTruthy();
    expect(screen.getByText("31 recipes")).toBeTruthy();
    expect(mocks.getUser).toHaveBeenCalledWith("u1");
  });

  it("changes the role and loads the user again", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("radio", { name: "Admin" }));
    await waitFor(() => expect(mocks.setUserRole).toHaveBeenCalledWith("u1", "admin"));
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Role changed"));
  });

  it("suspends with a reason: the confirmation opens over the page, which keeps its inputs", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText("Reason (shown to Leo)"), { target: { value: "spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Suspend Leo" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Suspend Leo?" });
    expect(mocks.banUser).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Leo", hidden: true })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(mocks.banUser).toHaveBeenCalled());
    const [id, body] = mocks.banUser.mock.calls[0];
    expect(id).toBe("u1");
    expect(body.reason).toBe("spam");
    expect(body.expiresAt).toBeTruthy();
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  });

  it("keeps the typed reason when the suspension is cancelled", async () => {
    renderPage();
    fireEvent.change(await screen.findByLabelText("Reason (shown to Leo)"), { target: { value: "spam" } });
    fireEvent.click(screen.getByRole("button", { name: "Suspend Leo" }));
    fireEvent.click(within(await screen.findByRole("alertdialog", { name: "Suspend Leo?" })).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect((screen.getByLabelText("Reason (shown to Leo)") as HTMLInputElement).value).toBe("spam");
    expect(mocks.banUser).not.toHaveBeenCalled();
  });

  it("keeps the page and shows the error when suspending fails", async () => {
    mocks.banUser.mockRejectedValue(new Error("nope"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Suspend Leo" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(screen.getByRole("heading", { name: "Leo" })).toBeTruthy();
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
  });

  it("lifts the suspension of a suspended user and has no suspend form then", async () => {
    mocks.getUser.mockResolvedValue(user({ banned: true, banReason: "spam", banExpires: new Date(2027, 0, 12, 12).toISOString() }));
    renderPage();
    expect(await screen.findByText(/Suspended until 12 Jan 2027/)).toBeTruthy();
    expect(screen.getByText(/Reason: spam/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Suspend Leo" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lift suspension" }));
    await waitFor(() => expect(mocks.unbanUser).toHaveBeenCalledWith("u1"));
  });

  it("logs a user out everywhere after a confirmation, over the page, and says it takes their API keys too", async () => {
    renderPage();
    expect(await screen.findByText(/and revokes their API keys/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Log out everywhere" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Log out Leo everywhere?" });
    expect(mocks.logOutUserEverywhere).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Log out everywhere" }));
    await waitFor(() => expect(mocks.logOutUserEverywhere).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("heading", { name: "Leo" })).toBeTruthy();
  });

  it("closes the log out confirmation on cancel without logging out", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Log out everywhere" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.logOutUserEverywhere).not.toHaveBeenCalled();
  });

  it("turns off 2FA after a confirmation", async () => {
    mocks.getUser.mockResolvedValue(user({ twoFactorEnabled: true }));
    mocks.turnOffUserTwoFactor.mockResolvedValue(user());
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Turn off 2FA" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Turn off 2FA for Leo?" });
    expect(mocks.turnOffUserTwoFactor).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn off 2FA" }));
    await waitFor(() => expect(mocks.turnOffUserTwoFactor).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Two-factor authentication turned off"));
  });

  it("offers no 2FA switch without 2FA, or on the own account", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    expect(screen.queryByRole("button", { name: "Turn off 2FA" })).toBeNull();
  });

  it("offers to mark an unconfirmed email as confirmed, and only then", async () => {
    mocks.getUser.mockResolvedValue(user({ emailVerified: false }));
    mocks.markEmailVerified.mockResolvedValue(user());
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Mark email as confirmed" }));
    await waitFor(() => expect(mocks.markEmailVerified).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalledTimes(2));
  });

  it("does not offer to confirm an email that is confirmed", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    expect(screen.queryByRole("button", { name: "Mark email as confirmed" })).toBeNull();
  });

  it("creates a reset link to copy, and mails it when email is set up", async () => {
    mocks.createResetLink.mockResolvedValue({ link: "http://localhost/reset-password/abc", expiresAt: new Date(2027, 0, 1, 12).toISOString() });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Create link" }));
    expect(await screen.findByText("http://localhost/reset-password/abc")).toBeTruthy();
    expect(screen.getByText(/Valid until 1 Jan 2027/)).toBeTruthy();
  });

  it("only says that the reset link was sent when email is set up", async () => {
    mocks.emailEnabled = true;
    mocks.createResetLink.mockResolvedValue({ link: null, expiresAt: new Date(2027, 0, 1, 12).toISOString() });
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Send link" }));
    expect(await screen.findByText(/^Sent to Leo\. The link works until 1 Jan 2027/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("has no reset link when password login is off", async () => {
    mocks.passwordLogin = false;
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    expect(screen.queryByRole("button", { name: "Create link" })).toBeNull();
  });

  it("deletes a user only after the email is typed, then goes back to the list entry it came from", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Delete Leo" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Leo?" });
    const confirm = within(dialog).getByRole("button", { name: "Delete" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Confirmation"), { target: { value: "leo@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalledWith("u1"));
    expect(await screen.findByText("The list")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/admin/users?q=leo");
    expect(mocks.toast.success).toHaveBeenCalledWith("Account deleted");
  });

  it("goes to the list after a delete when the page was opened from outside the app", async () => {
    renderPage("u1", ["/admin/users/u1"]);
    fireEvent.click(await screen.findByRole("button", { name: "Delete Leo" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText("Confirmation"), { target: { value: "leo@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("The list")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/admin/users");
  });

  it("stays on the page and shows the error when the delete fails", async () => {
    mocks.deleteUser.mockRejectedValue(new Error("nope"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Delete Leo" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText("Confirmation"), { target: { value: "leo@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(screen.queryByText("The list")).toBeNull();
    expect(screen.getByRole("heading", { name: "Leo" })).toBeTruthy();
  });

  it("gives the own account no suspend, delete, log out or role change", async () => {
    mocks.getUser.mockResolvedValue(user({ id: "admin-1", name: "Ada", username: "ada", email: "ada@example.com", role: "admin", twoFactorEnabled: true }));
    renderPage("admin-1");
    expect(await screen.findByText(/This is your own account/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Suspend/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete Ada/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Log out everywhere" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Turn off 2FA" })).toBeNull();
    expect(screen.getByRole("radiogroup", { name: "Role" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("says when the user does not exist and leads back to the list", async () => {
    mocks.getUser.mockRejectedValue(new ApiRequestError(404, "not_found", "User not found"));
    renderPage();
    expect(await screen.findByText("User not found")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByRole("link", { name: "Back to users" }).getAttribute("href")).toBe("/admin/users");
  });

  it("offers to try again when the user does not load", async () => {
    mocks.getUser.mockRejectedValueOnce(new Error("offline"));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Leo" })).toBeTruthy();
  });
});
