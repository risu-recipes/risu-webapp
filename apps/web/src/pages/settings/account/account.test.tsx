import type { LinkedAccount } from "../../../api/auth";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { Account } from "./account";

const mocks = vi.hoisted(() => ({ listLinkedAccounts: vi.fn(), setPassword: vi.fn(), toastDanger: vi.fn(), toastSuccess: vi.fn(), sendVerificationEmail: vi.fn(), passwordLogin: true, emailEnabled: false, emailVerified: true }));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { danger: mocks.toastDanger, success: mocks.toastSuccess } }));
vi.mock("../../../api/me", () => ({ setPassword: mocks.setPassword }));
vi.mock("../../../api/auth", () => ({
  listLinkedAccounts: mocks.listLinkedAccounts,
  listSessions: () => Promise.resolve({ sessions: [], currentId: null }),
  changeEmail: vi.fn(),
  changePassword: vi.fn(),
  sendVerificationEmail: mocks.sendVerificationEmail,
}));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { email: "ada@example.com", emailVerified: mocks.emailVerified, twoFactorEnabled: false }, refresh: vi.fn() }) }));
vi.mock("../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: { oidcProviders: [], emailEnabled: mocks.emailEnabled, passwordLogin: mocks.passwordLogin } }) }));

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
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows the sections for an account with a password", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    expect(await screen.findByRole("option", { name: /Change email/ })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Change password" })).toBeTruthy();
    expect(screen.getByText("Two-factor authentication")).toBeTruthy();
    expect(screen.getByText("Active sessions")).toBeTruthy();
    expect(screen.getByText("ada@example.com")).toBeTruthy();
  });

  it("ends with the danger zone", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    const button = await screen.findByRole("button", { name: "Delete my account" });
    const sessions = screen.getByText("Active sessions");
    expect(sessions.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
    await screen.findByRole("option", { name: /Change email/ });
    expect(screen.queryByText("Your email address is not verified yet.")).toBeNull();
    unmount();
    mocks.emailEnabled = false;
    mocks.emailVerified = false;
    renderAccount();
    await screen.findByRole("option", { name: /Change email/ });
    expect(screen.queryByText("Your email address is not verified yet.")).toBeNull();
  });

  it("tells why linking a provider failed and drops the error from the address", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount("/settings/account?error=email_does_not_match");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/settings/account"));
    expect(mocks.toastDanger).toHaveBeenCalledExactlyOnceWith(
      "The provider account has a different email address than yours, so it was not linked."
    );
  });

  it("leaves out the password change for an account without a password", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a2", providerId: "authentik", accountId: "sub" }]);
    renderAccount();
    expect(await screen.findByRole("option", { name: /Change email/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: "Change password" })).toBeNull();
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
    expect(await screen.findByRole("option", { name: "Change password" })).toBeTruthy();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Password set", expect.anything());
  });

  it("does not offer to set a password when password login is off", async () => {
    mocks.passwordLogin = false;
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a2", providerId: "authentik", accountId: "sub" }]);
    renderAccount();
    expect(await screen.findByRole("option", { name: /Change email/ })).toBeTruthy();
    expect(screen.queryByRole("option", { name: /Set a password/ })).toBeNull();
  });

  it("opens the password dialog with current, new and confirmation fields", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    renderAccount();
    fireEvent.click(await screen.findByRole("option", { name: "Change password" }));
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
