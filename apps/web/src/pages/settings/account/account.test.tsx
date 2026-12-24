import type { LinkedAccount } from "@/api/auth";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { Account } from "./account";

const mocks = vi.hoisted(() => ({
  listLinkedAccounts: vi.fn(),
  setPassword: vi.fn(),
  toastDanger: vi.fn(),
  toastSuccess: vi.fn(),
  sendVerificationEmail: vi.fn(),
  passwordLogin: true,
  emailEnabled: false,
  emailVerified: true,
  twoFactorEnabled: false,
  oidcProviders: [] as { id: string; name: string }[],
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { danger: mocks.toastDanger, success: mocks.toastSuccess } }));
vi.mock("@/api/me", () => ({ setPassword: mocks.setPassword }));
vi.mock("@/api/auth", () => ({
  listLinkedAccounts: mocks.listLinkedAccounts,
  listSessions: () => Promise.resolve({ sessions: [{ id: "s1" }, { id: "s2" }, { id: "s3" }], currentId: "s1" }),
  changeEmail: vi.fn(),
  changePassword: vi.fn(),
  sendVerificationEmail: mocks.sendVerificationEmail,
}));
vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { username: "ada", email: "ada@example.com", emailVerified: mocks.emailVerified, twoFactorEnabled: mocks.twoFactorEnabled }, refresh: vi.fn() }) }));
vi.mock("@/hooks/useInstance", () => ({ useInstance: () => ({ instance: { oidcProviders: mocks.oidcProviders, emailEnabled: mocks.emailEnabled, passwordLogin: mocks.passwordLogin } }) }));

const password: LinkedAccount = { id: "a1", providerId: "credential", accountId: "u1" };
const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
};
const renderAccount = (url = "/settings/account") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Account />
      <Where />
    </MemoryRouter>
  );

describe("account", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.passwordLogin = true;
    mocks.emailEnabled = false;
    mocks.emailVerified = true;
    mocks.twoFactorEnabled = false;
    mocks.oidcProviders = [];
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("is titled Account & security and has only rows, each with its value", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    expect(screen.getByRole("heading", { level: 1, name: "Account & security" })).toBeTruthy();
    expect((await screen.findByRole("option", { name: /^Email/ })).textContent).toContain("ada@example.com");
    expect(screen.getByRole("option", { name: "Password" })).toBeTruthy();
    expect(screen.getByRole("option", { name: /^Two-factor/ }).textContent).toContain("Off");
    await waitFor(() => expect(screen.getByRole("option", { name: /^Devices/ }).textContent).toContain("3"));
    // Without providers there is nothing to link
    expect(screen.queryByRole("option", { name: /^Linked sign-ins/ })).toBeNull();
  });

  it("leads to the pages of two-factor, linked sign-ins and devices", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password, { id: "a2", providerId: "authentik", accountId: "sub" }]);
    mocks.oidcProviders = [{ id: "authentik", name: "Authentik" }, { id: "google", name: "Google" }];
    mocks.twoFactorEnabled = true;
    renderAccount();
    const linked = await screen.findByRole("option", { name: /^Linked sign-ins/ });
    expect(linked.textContent).toContain("1");
    expect(linked.getAttribute("href")).toBe("/settings/account/linked");
    expect(screen.getByRole("option", { name: /^Two-factor/ }).getAttribute("href")).toBe("/settings/account/two-factor");
    expect(screen.getByRole("option", { name: /^Two-factor/ }).textContent).toContain("On");
    expect(screen.getByRole("option", { name: /^Devices/ }).getAttribute("href")).toBe("/settings/account/devices");
  });

  it("says that a confirmed email cannot change on a server without mail", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    const row = await screen.findByRole("option", { name: /^Email/ });
    expect(row.getAttribute("aria-disabled")).toBe("true");
    expect(row.textContent).toContain("Cannot be changed: your email is confirmed");
  });

  it("ends with the red delete row in a card of its own, which opens the confirmation with what happens", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    const card = await screen.findByRole("listbox", { name: "Delete account" });
    const row = await within(card).findByRole("option", { name: "Delete account" });
    expect((await screen.findByRole("option", { name: /^Devices/ })).compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText(/Your private recipes will be deleted/)).toBeNull();
    fireEvent.click(row);
    expect(await screen.findByText(/Your private recipes will be deleted/)).toBeTruthy();
  });

  it("says the email is not verified and sends the link again", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    mocks.emailEnabled = true;
    mocks.emailVerified = false;
    mocks.sendVerificationEmail.mockResolvedValue(undefined);
    renderAccount();
    expect(await screen.findByText("Your email address is not verified yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Send link again" }));
    await waitFor(() => expect(mocks.sendVerificationEmail).toHaveBeenCalledWith("ada@example.com"));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith("Verification link sent", expect.anything()));
  });

  it("tells when too many links were sent to the address", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    mocks.emailEnabled = true;
    mocks.emailVerified = false;
    mocks.sendVerificationEmail.mockRejectedValue(new ApiRequestError(429, "VERIFY_MAIL_LIMIT", "x", undefined, 40 * 60));
    renderAccount();
    fireEvent.click(await screen.findByRole("button", { name: "Send link again" }));
    await waitFor(() => expect(mocks.toastDanger).toHaveBeenCalledWith(expect.stringContaining("several verification links")));
  });

  it("shows no verification notice for a verified address or without email", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    mocks.emailEnabled = true;
    const { unmount } = renderAccount();
    await screen.findByRole("option", { name: /^Email/ });
    expect(screen.queryByText("Your email address is not verified yet.")).toBeNull();
    unmount();
    mocks.emailEnabled = false;
    mocks.emailVerified = false;
    renderAccount();
    await screen.findByRole("option", { name: /^Email/ });
    expect(screen.queryByText("Your email address is not verified yet.")).toBeNull();
  });

  it("tells that the link to verify the address expired and drops the error from the address", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount("/settings/account?error=TOKEN_EXPIRED");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/settings/account"));
    expect(mocks.toastDanger).toHaveBeenCalledExactlyOnceWith("The link to verify your email address has expired. Send a new one.");
  });

  it("leaves out the password change for an account without a password", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a2", providerId: "authentik", accountId: "sub" }]);
    renderAccount();
    expect(await screen.findByRole("option", { name: /^Email/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Password" })).toBeNull();
  });

  it("lets an account without a password set one, and then offers to change it", async () => {
    const sso = { id: "a2", providerId: "authentik", accountId: "sub" };
    mocks.listLinkedAccounts.mockResolvedValueOnce([sso]).mockResolvedValue([sso, password]);
    mocks.setPassword.mockResolvedValue(undefined);
    renderAccount();
    fireEvent.click(await screen.findByRole("option", { name: /Set a password/ }));
    fireEvent.change(await screen.findByLabelText("New password"), { target: { value: "a brand new password" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "a brand new password" } });
    fireEvent.click(screen.getByRole("button", { name: "Set password" }));
    await waitFor(() => expect(mocks.setPassword).toHaveBeenCalledWith("a brand new password"));
    expect(await screen.findByRole("option", { name: "Password" })).toBeTruthy();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Password set", expect.anything());
  });

  it("does not offer to set a password when password login is off", async () => {
    mocks.passwordLogin = false;
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a2", providerId: "authentik", accountId: "sub" }]);
    renderAccount();
    expect(await screen.findByRole("option", { name: /^Email/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Set a password/ })).toBeNull();
  });

  it("opens the password dialog with current, new and confirmation fields", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    fireEvent.click(await screen.findByRole("option", { name: "Password" }));
    expect(await screen.findByLabelText("Current password")).toBeTruthy();
    expect(screen.getByLabelText("New password")).toBeTruthy();
    expect(screen.getByLabelText("Confirm new password")).toBeTruthy();
  });

  it("offers to try again when loading failed", async () => {
    mocks.listLinkedAccounts.mockRejectedValue(new Error("offline"));
    renderAccount();
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
