import type { LinkedAccount } from "../../../api/auth";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { Data } from "./data";

const mocks = vi.hoisted(() => ({
  listLinkedAccounts: vi.fn(),
  signOutOfSession: vi.fn(),
  deleteAccount: vi.fn(),
  exportMyData: vi.fn(),
  assign: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));
vi.mock("../../../api/auth", () => ({ listLinkedAccounts: mocks.listLinkedAccounts, signOutOfSession: mocks.signOutOfSession }));
vi.mock("../../../api/me", () => ({ deleteAccount: mocks.deleteAccount, exportMyData: mocks.exportMyData }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { username: "jan" } }) }));

const password: LinkedAccount = { id: "a1", providerId: "credential", accountId: "u1" };

const renderData = () =>
  render(
    <MemoryRouter>
      <Data />
    </MemoryRouter>
  );

describe("data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("location", { assign: mocks.assign });
    mocks.listLinkedAccounts.mockResolvedValue([password]);
    mocks.deleteAccount.mockResolvedValue(undefined);
    mocks.exportMyData.mockResolvedValue(undefined);
  });

  it("copies the AI instructions, also without the clipboard API", async () => {
    vi.stubGlobal("navigator", { clipboard: undefined });
    const exec = vi.fn().mockReturnValue(true);
    document.execCommand = exec;
    renderData();
    fireEvent.click(await screen.findByRole("option", { name: /Copy AI instructions/ }));
    await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("AI instructions copied"));
    expect(exec).toHaveBeenCalledWith("copy");
    vi.unstubAllGlobals();
  });

  it("tells when the AI instructions could not be copied", async () => {
    vi.stubGlobal("navigator", { clipboard: undefined });
    document.execCommand = vi.fn().mockReturnValue(false);
    renderData();
    fireEvent.click(await screen.findByRole("option", { name: /Copy AI instructions/ }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Could not copy to clipboard"));
    vi.unstubAllGlobals();
  });

  it("downloads the export of the server", async () => {
    renderData();
    fireEvent.click(await screen.findByRole("button", { name: "Export" }));
    await waitFor(() => expect(mocks.exportMyData).toHaveBeenCalled());
  });

  it("tells when the export fails", async () => {
    mocks.exportMyData.mockRejectedValue(new ApiRequestError(429, "rate_limited", "Slow down"));
    renderData();
    fireEvent.click(await screen.findByRole("button", { name: "Export" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Too many attempts. Try again later."));
  });

  it("says the export is a zip with the pictures and links to the import from a file", async () => {
    renderData();
    expect(screen.getByText(/A zip file with your recipes and their pictures/)).toBeTruthy();
    const row = screen.getByRole("option", { name: /Import from a file/ });
    expect(row.getAttribute("href")).toBe("/settings/data/import");
    expect(row.textContent).toContain("A Risu export, or recipes from Mealie, Tandoor, Paprika and more");
  });

  it("links to the recipe editor's import", async () => {
    renderData();
    expect(screen.getByRole("option", { name: /Import a recipe/ }).getAttribute("href")).toBe("/add-recipe?import");
    // The import takes website links as well as JSON
    expect(screen.getByRole("option", { name: /Import a recipe/ }).textContent).toContain("From a website link, or as JSON from an AI chat");
  });
});
