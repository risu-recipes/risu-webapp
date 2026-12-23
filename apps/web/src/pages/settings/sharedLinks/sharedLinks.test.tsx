import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SharedLinks } from "./sharedLinks";

const mocks = vi.hoisted(() => ({
  listMyShareLinks: vi.fn(),
  revokeShareLink: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  copyText: vi.fn(),
}));

vi.mock("../../../api/shareLinks", () => ({ listMyShareLinks: mocks.listMyShareLinks, revokeShareLink: mocks.revokeShareLink }));
vi.mock("../../../utils/clipboard", () => ({ copyText: mocks.copyText }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const link = (id: string, title: string) => ({
  id,
  recipeId: `r-${id}`,
  url: `https://recipes.example.com/s/token-${id}`,
  createdAt: "2026-12-03T10:00:00.000Z",
  expiresAt: null,
  expired: false,
  recipe: { id: `r-${id}`, title },
});

const renderPage = () =>
  render(
    <MemoryRouter>
      <SharedLinks />
    </MemoryRouter>
  );

describe("shared links", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listMyShareLinks.mockResolvedValue([link("a", "Plum cake"), link("b", "Banana bread")]);
  });

  it("lists the links with the recipe titles", async () => {
    renderPage();
    expect(await screen.findByText("Plum cake")).toBeTruthy();
    expect(screen.getByText("Banana bread")).toBeTruthy();
  });

  it("copies a link again, named after its recipe", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Copy the link of Banana bread" }));
    expect(mocks.copyText).toHaveBeenCalledWith("https://recipes.example.com/s/token-b", { success: "Link copied", failure: "Could not copy the link" });
  });

  it("revokes the link of the recipe", async () => {
    mocks.revokeShareLink.mockResolvedValue(undefined);
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Revoke the link of Banana bread" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke the link of Banana bread?" });
    expect(mocks.revokeShareLink).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(mocks.revokeShareLink).toHaveBeenCalledWith("r-b", "b"));
    await waitFor(() => expect(mocks.listMyShareLinks).toHaveBeenCalledTimes(2));
  });

  it("says so without links", async () => {
    mocks.listMyShareLinks.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/You have not shared a recipe/)).toBeTruthy();
  });
});
