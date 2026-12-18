import type { LinkedAccount } from "../../../../api/auth";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { i18n } from "../../../../i18n/i18n";
import { LinkedAccounts } from "./linkedAccounts";

const mocks = vi.hoisted(() => ({
  linkProvider: vi.fn(),
  unlinkProvider: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../../api/auth", () => ({ linkProvider: mocks.linkProvider, unlinkProvider: mocks.unlinkProvider }));
vi.mock("../../../../hooks/useInstance", () => ({
  useInstance: () => ({
    instance: { oidcProviders: [{ id: "authentik", name: "Authentik", icon: "key" }, { id: "google", name: "Google", icon: "globe" }] },
  }),
}));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const password: LinkedAccount = { id: "a1", providerId: "credential", accountId: "u1" };
const authentik: LinkedAccount = { id: "a2", providerId: "authentik", accountId: "sub" };

describe("linkedAccounts", () => {
  const onChanged = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.linkProvider.mockResolvedValue(undefined);
    mocks.unlinkProvider.mockResolvedValue(undefined);
  });

  it("lists each provider with its state and the password", () => {
    render(<LinkedAccounts accounts={[password, authentik]} onChanged={onChanged} />);
    expect(screen.getByText("Email and password")).toBeTruthy();
    expect(screen.getByText("Linked")).toBeTruthy();
    expect(screen.getByText("Not linked")).toBeTruthy();
  });

  it("links a provider", async () => {
    render(<LinkedAccounts accounts={[password, authentik]} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "Link Google" }));
    await waitFor(() => expect(mocks.linkProvider).toHaveBeenCalledWith("google"));
  });

  it("unlinks a provider by its account and loads the list again", async () => {
    render(<LinkedAccounts accounts={[password, authentik]} onChanged={onChanged} />);
    fireEvent.click(screen.getByRole("button", { name: "Unlink Authentik" }));
    await waitFor(() => expect(mocks.unlinkProvider).toHaveBeenCalledWith("a2"));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
  });

  it("does not unlink the last way to log in", () => {
    render(<LinkedAccounts accounts={[authentik]} onChanged={onChanged} />);
    expect(screen.getByRole("button", { name: "Unlink Authentik" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("Your only way to log in")).toBeTruthy();
  });

  describe("in German", () => {
    beforeEach(async () => {
      await i18n.changeLanguage("de");
    });
    afterEach(async () => {
      await i18n.changeLanguage("en");
    });

    it("names the buttons as whole sentences", () => {
      render(<LinkedAccounts accounts={[password, authentik]} onChanged={onChanged} />);
      expect(screen.getByRole("button", { name: "Authentik trennen" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Google verknüpfen" })).toBeTruthy();
    });
  });
});
