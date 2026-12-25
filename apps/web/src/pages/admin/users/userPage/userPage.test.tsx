import type { FC } from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeAdminUser } from "@/test/adminFixtures";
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

vi.mock("@/api/admin", () => ({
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
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: { passwordLogin: mocks.passwordLogin, emailEnabled: mocks.emailEnabled } }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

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
    mocks.getUser.mockResolvedValue(makeAdminUser());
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

  it("shows the header with one meta line", async () => {
    renderPage();
    expect(await screen.findByRole("heading", { name: "Leo" })).toBeTruthy();
    expect(screen.getByText("@leo · leo@example.com")).toBeTruthy();
    expect(screen.getByText("Joined Mar 2026 · 31 recipes")).toBeTruthy();
    expect(mocks.getUser).toHaveBeenCalledWith("u1");
  });

  it("has plain Role and Access labels, a card of rows and the red delete row in its own card at the end", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    const labels = Array.from(document.querySelectorAll(".section-label"));
    expect(labels.map((label) => label.textContent)).toEqual(["Role", "Access"]);
    expect(labels.every((label) => label.querySelector("svg") === null)).toBe(true);
    const rows = within(screen.getByRole("listbox", { name: "Access" })).getAllByRole("option").map((row) => row.textContent);
    expect(rows).toEqual(["Create reset link", "Log out everywhere", "Suspend…"]);
    const remove = within(screen.getByRole("listbox", { name: "Delete account" })).getByRole("option", { name: "Delete account…" });
    expect(screen.getByRole("option", { name: "Suspend…" }).compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("changes the role and loads the user again", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("radio", { name: "Admin" }));
    await waitFor(() => expect(mocks.setUserRole).toHaveBeenCalledWith("u1", "admin"));
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Role changed"));
  });

  it("says that the open invites of an admin go with the role or a suspension", async () => {
    mocks.getUser.mockResolvedValue(makeAdminUser({ role: "admin" }));
    renderPage();
    expect(await screen.findByText("If Leo becomes a user, the open invites they made stop working.")).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: "Suspend…" }));
    expect(within(await screen.findByRole("dialog", { name: "Suspend Leo" })).getByText("The open invites Leo made stop working.")).toBeTruthy();
  });

  it("suspends with a duration and a reason from the sheet, which is the confirmation", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Suspend…" }));
    const dialog = await screen.findByRole("dialog", { name: "Suspend Leo" });
    expect(within(dialog).getByText("Shown to Leo. They are logged out at once.")).toBeTruthy();
    expect(within(dialog).queryByText(/open invites/)).toBeNull();
    expect(within(dialog).getByRole("button", { name: /Duration/ }).textContent).toContain("7 days");
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "spam" } });
    expect(mocks.banUser).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(mocks.banUser).toHaveBeenCalled());
    const [id, body] = mocks.banUser.mock.calls[0];
    expect(id).toBe("u1");
    expect(body.reason).toBe("spam");
    expect(body.expiresAt).toBeTruthy();
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Suspend Leo" })).toBeNull());
    // A later suspension (once this one is lifted) does not start with the old reason
    fireEvent.click(screen.getByRole("option", { name: "Suspend…" }));
    expect((within(await screen.findByRole("dialog", { name: "Suspend Leo" })).getByLabelText("Reason") as HTMLInputElement).value).toBe("");
  });

  it("suspends nobody when the sheet is cancelled, and keeps the typed reason for the next try", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Suspend…" }));
    const dialog = await screen.findByRole("dialog", { name: "Suspend Leo" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "spam" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Suspend Leo" })).toBeNull());
    expect(mocks.banUser).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("option", { name: "Suspend…" }));
    expect((within(await screen.findByRole("dialog", { name: "Suspend Leo" })).getByLabelText("Reason") as HTMLInputElement).value).toBe("spam");
  });

  it("keeps the sheet open with what was typed and shows the error when suspending fails", async () => {
    mocks.banUser.mockRejectedValue(new Error("nope"));
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Suspend…" }));
    const dialog = await screen.findByRole("dialog", { name: "Suspend Leo" });
    fireEvent.change(within(dialog).getByLabelText("Reason"), { target: { value: "spam" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Suspend" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Suspend" }).hasAttribute("disabled")).toBe(false));
    expect(screen.getByRole("dialog", { name: "Suspend Leo" })).toBe(dialog);
    expect((within(dialog).getByLabelText("Reason") as HTMLInputElement).value).toBe("spam");
    // The page stays behind the sheet
    expect(screen.getByRole("heading", { name: "Leo", hidden: true })).toBeTruthy();
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
  });

  it("lifts the suspension of a suspended user and has no suspend form then", async () => {
    mocks.getUser.mockResolvedValue(makeAdminUser({ banned: true, banReason: "spam", banExpires: new Date(2027, 0, 12, 12).toISOString() }));
    renderPage();
    const row = await screen.findByRole("option", { name: /^Lift suspension/ });
    expect(row.textContent).toContain("Suspended until 12 Jan 2027 · Reason: spam");
    expect(screen.queryByRole("option", { name: "Suspend…" })).toBeNull();
    fireEvent.click(row);
    await waitFor(() => expect(mocks.unbanUser).toHaveBeenCalledWith("u1"));
  });

  it("logs a user out everywhere after a confirmation, over the page, and says it takes their API keys too", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Log out everywhere" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Log out Leo everywhere?" });
    expect(within(dialog).getByText(/revokes their API keys and turns off their calendar feed/)).toBeTruthy();
    expect(mocks.logOutUserEverywhere).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Log out everywhere" }));
    await waitFor(() => expect(mocks.logOutUserEverywhere).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByRole("heading", { name: "Leo" })).toBeTruthy();
  });

  it("closes the log out confirmation on cancel without logging out", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Log out everywhere" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.logOutUserEverywhere).not.toHaveBeenCalled();
  });

  it("turns off 2FA after a confirmation", async () => {
    mocks.getUser.mockResolvedValue(makeAdminUser({ twoFactorEnabled: true }));
    mocks.turnOffUserTwoFactor.mockResolvedValue(makeAdminUser());
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Turn off 2FA" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Turn off 2FA for Leo?" });
    expect(mocks.turnOffUserTwoFactor).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Turn off 2FA" }));
    await waitFor(() => expect(mocks.turnOffUserTwoFactor).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Two-factor authentication turned off"));
  });

  it("offers no 2FA switch without 2FA, or on the own account", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    expect(screen.queryByRole("option", { name: "Turn off 2FA" })).toBeNull();
  });

  it("offers to mark an unconfirmed email as confirmed, and only then", async () => {
    mocks.getUser.mockResolvedValue(makeAdminUser({ emailVerified: false }));
    mocks.markEmailVerified.mockResolvedValue(makeAdminUser());
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Mark email as confirmed" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Mark this email as confirmed?" });
    expect(within(dialog).getByText(/Sign-in through a provider only works/)).toBeTruthy();
    expect(mocks.markEmailVerified).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Mark email as confirmed" }));
    await waitFor(() => expect(mocks.markEmailVerified).toHaveBeenCalledWith("u1"));
    await waitFor(() => expect(mocks.getUser).toHaveBeenCalledTimes(2));
  });

  it("does not offer to confirm an email that is confirmed", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    expect(screen.queryByRole("option", { name: "Mark email as confirmed" })).toBeNull();
  });

  it("creates a reset link to copy, and mails it when email is set up", async () => {
    mocks.createResetLink.mockResolvedValue({ link: "http://localhost/reset-password/abc", expiresAt: new Date(2027, 0, 1, 12).toISOString() });
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Create reset link" }));
    expect(await screen.findByText("http://localhost/reset-password/abc")).toBeTruthy();
    expect(screen.getByText(/Valid until 1 Jan 2027/)).toBeTruthy();
  });

  it("only says that the reset link was sent when email is set up", async () => {
    mocks.emailEnabled = true;
    mocks.createResetLink.mockResolvedValue({ link: null, expiresAt: new Date(2027, 0, 1, 12).toISOString() });
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Send reset link" }));
    expect(await screen.findByText(/^Sent to Leo\. The link works until 1 Jan 2027/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("has no reset link when password login is off", async () => {
    mocks.passwordLogin = false;
    renderPage();
    await screen.findByRole("heading", { name: "Leo" });
    expect(screen.queryByRole("option", { name: "Create reset link" })).toBeNull();
  });

  it("deletes a user only after the email is typed, then goes back to the list entry it came from", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Delete account…" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Leo?" });
    const confirm = within(dialog).getByRole("button", { name: "Delete" });
    expect(confirm.hasAttribute("disabled")).toBe(true);
    fireEvent.change(within(dialog).getByLabelText("Type \"leo@example.com\" to confirm"), { target: { value: "leo@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteUser).toHaveBeenCalledWith("u1"));
    expect(await screen.findByText("The list")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/admin/users?q=leo");
    expect(mocks.toast.success).toHaveBeenCalledWith("Account deleted");
  });

  it("goes to the list after a delete when the page was opened from outside the app", async () => {
    renderPage("u1", ["/admin/users/u1"]);
    fireEvent.click(await screen.findByRole("option", { name: "Delete account…" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText("Type \"leo@example.com\" to confirm"), { target: { value: "leo@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("The list")).toBeTruthy();
    expect(screen.getByTestId("where").textContent).toBe("/admin/users");
  });

  it("stays on the page and shows the error when the delete fails", async () => {
    mocks.deleteUser.mockRejectedValue(new Error("nope"));
    renderPage();
    fireEvent.click(await screen.findByRole("option", { name: "Delete account…" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.change(within(dialog).getByLabelText("Type \"leo@example.com\" to confirm"), { target: { value: "leo@example.com" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalled());
    expect(screen.queryByText("The list")).toBeNull();
    expect(screen.getByRole("heading", { name: "Leo" })).toBeTruthy();
  });

  it("gives the own account no suspend, delete, log out or role change", async () => {
    mocks.getUser.mockResolvedValue(makeAdminUser({ id: "admin-1", name: "Ada", username: "ada", email: "ada@example.com", role: "admin", twoFactorEnabled: true }));
    renderPage("admin-1");
    expect(await screen.findByText(/This is your own account/)).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Suspend/ })).toBeNull();
    expect(screen.queryByRole("option", { name: "Delete account…" })).toBeNull();
    expect(screen.queryByRole("option", { name: "Log out everywhere" })).toBeNull();
    expect(screen.queryByRole("option", { name: "Turn off 2FA" })).toBeNull();
    // Only the reset link stays
    expect(screen.getByRole("option", { name: "Create reset link" })).toBeTruthy();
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
