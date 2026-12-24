import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TwoFactor } from "./twoFactor";

const mocks = vi.hoisted(() => ({ listLinkedAccounts: vi.fn(), twoFactorEnabled: false }));

vi.mock("../../../../api/auth", () => ({ listLinkedAccounts: mocks.listLinkedAccounts, newBackupCodes: vi.fn(), turnOffTwoFactor: vi.fn() }));
vi.mock("../../../../contexts/authContext", () => ({ useAuth: () => ({ user: { twoFactorEnabled: mocks.twoFactorEnabled }, refresh: vi.fn() }) }));
vi.mock("../../../../hooks/useInstance", () => ({ useInstance: () => ({ instance: null, isLoading: true, isError: false }) }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <TwoFactor />
    </MemoryRouter>
  );

describe("two-factor page", () => {
  beforeEach(() => {
    mocks.twoFactorEnabled = false;
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a1", providerId: "credential", accountId: "u1" }]);
  });

  it("offers the set-up while it is off", async () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Two-factor" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Set up" })).toBeTruthy();
  });

  it("explains that an account without a password cannot turn it on", async () => {
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a2", providerId: "authentik", accountId: "sub" }]);
    renderPage();
    expect(await screen.findByText(/Two-factor needs a password/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Set up" })).toBeNull();
  });

  it("has the backup codes row and the red turn off row while it is on", async () => {
    mocks.twoFactorEnabled = true;
    renderPage();
    expect(await screen.findByRole("option", { name: "New backup codes" })).toBeTruthy();
    expect(screen.getByRole("listbox", { name: "Turn off" })).toBeTruthy();
  });
});
