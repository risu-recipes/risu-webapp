import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LinkedSignIns } from "./linkedSignIns";

const mocks = vi.hoisted(() => ({ listLinkedAccounts: vi.fn(), toastDanger: vi.fn() }));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: { danger: mocks.toastDanger, success: vi.fn() } }));
vi.mock("../../../../api/auth", () => ({ listLinkedAccounts: mocks.listLinkedAccounts, linkProvider: vi.fn(), unlinkProvider: vi.fn() }));
vi.mock("../../../../hooks/useInstance", () => ({
  useInstance: () => ({ instance: { passwordLogin: true, oidcProviders: [{ id: "authentik", name: "Authentik" }, { id: "google", name: "Google" }] } }),
}));

const Where = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="where">{pathname + search}</p>;
};

const renderPage = (url = "/settings/account/linked") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <LinkedSignIns />
      <Where />
    </MemoryRouter>
  );

describe("linked sign-ins", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listLinkedAccounts.mockResolvedValue([{ id: "a1", providerId: "credential", accountId: "u1" }, { id: "a2", providerId: "authentik", accountId: "sub" }]);
  });

  it("is its own page with a link or unlink for each provider", async () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: "Linked sign-ins" })).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Unlink Authentik" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Link Google" })).toBeTruthy();
  });

  it("tells why linking failed when the provider sends the person back here", async () => {
    renderPage("/settings/account/linked?error=email_does_not_match");
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/settings/account/linked"));
    expect(mocks.toastDanger).toHaveBeenCalledWith("The provider account has a different email address than yours, so it was not linked.");
  });
});
