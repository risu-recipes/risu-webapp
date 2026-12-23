import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShareLinks } from "./shareLinks";

const mocks = vi.hoisted(() => ({
  listRecipeShareLinks: vi.fn(),
  createShareLink: vi.fn(),
  revokeShareLink: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  copyText: vi.fn(),
}));

vi.mock("../../api/shareLinks", () => ({
  listRecipeShareLinks: mocks.listRecipeShareLinks,
  createShareLink: mocks.createShareLink,
  revokeShareLink: mocks.revokeShareLink,
}));
vi.mock("../../utils/clipboard", () => ({ copyText: mocks.copyText }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const link = { id: "l1", recipeId: "r1", url: "https://recipes.example.com/s/old", createdAt: "2026-12-01T10:00:00.000Z", expiresAt: null, expired: false };

describe("share links of a recipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listRecipeShareLinks.mockResolvedValue([link]);
  });

  it("lists the existing links with their lifetime", async () => {
    mocks.listRecipeShareLinks.mockResolvedValue([link, { ...link, id: "l2", expiresAt: "2026-12-10T10:00:00.000Z", expired: true }]);
    render(<ShareLinks recipeId="r1" />);
    const list = await screen.findByRole("list", { name: "Links of this recipe" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(list.textContent).toContain("Created 1 Dec 2026 · no expiry");
    expect(list.textContent).toContain("expired 10 Dec 2026");
  });

  it("copies a working link again, but not an expired one", async () => {
    mocks.listRecipeShareLinks.mockResolvedValue([link, { ...link, id: "l2", url: "https://recipes.example.com/s/gone", expiresAt: "2026-12-10T10:00:00.000Z", expired: true }]);
    render(<ShareLinks recipeId="r1" />);
    const list = await screen.findByRole("list", { name: "Links of this recipe" });
    const copies = within(list).getAllByRole("button", { name: "Copy link" });
    expect(copies).toHaveLength(1);
    fireEvent.click(copies[0]!);
    expect(mocks.copyText).toHaveBeenCalledWith("https://recipes.example.com/s/old", { success: "Link copied", failure: "Could not copy the link" });
  });

  it("offers no copy for a link without its url", async () => {
    mocks.listRecipeShareLinks.mockResolvedValue([{ ...link, url: null }]);
    render(<ShareLinks recipeId="r1" />);
    const list = await screen.findByRole("list", { name: "Links of this recipe" });
    expect(within(list).queryByRole("button", { name: "Copy link" })).toBeNull();
    expect(within(list).getByRole("button", { name: "Revoke" })).toBeTruthy();
  });

  it("creates a link that does not expire and shows its url, saying it can be copied again", async () => {
    mocks.createShareLink.mockResolvedValue({ link, token: "tok", url: "https://recipes.example.com/s/tok" });
    render(<ShareLinks recipeId="r1" />);
    await screen.findByRole("list", { name: "Links of this recipe" });
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    const created = await screen.findByRole("region", { name: "Your new link" });
    expect(created.textContent).toContain("https://recipes.example.com/s/tok");
    expect(created.textContent).toContain("You can copy it again later");
    expect(created.textContent).not.toContain("You will not see this link again");
    expect(mocks.createShareLink).toHaveBeenCalledWith("r1", {});
    fireEvent.click(within(created).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("region", { name: "Your new link" })).toBeNull();
  });

  it("creates a link with an expiry", async () => {
    mocks.createShareLink.mockResolvedValue({ link, token: "tok", url: "https://x/s/tok" });
    render(<ShareLinks recipeId="r1" />);
    await screen.findByRole("list", { name: "Links of this recipe" });
    fireEvent.click(screen.getByRole("button", { name: /Link works for/ }));
    fireEvent.click(await screen.findByRole("option", { name: "7 days" }));
    fireEvent.click(screen.getByRole("button", { name: "Create link" }));
    await waitFor(() => expect(mocks.createShareLink).toHaveBeenCalledWith("r1", { expiresInDays: 7 }));
  });

  it("does not revoke a link when the question is cancelled", async () => {
    render(<ShareLinks recipeId="r1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke this link?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(mocks.revokeShareLink).not.toHaveBeenCalled();
  });

  it("revokes a link after asking", async () => {
    mocks.revokeShareLink.mockResolvedValue(undefined);
    render(<ShareLinks recipeId="r1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Revoke" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Revoke this link?" });
    expect(mocks.revokeShareLink).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Revoke" }));
    await waitFor(() => expect(mocks.revokeShareLink).toHaveBeenCalledWith("r1", "l1"));
    await waitFor(() => expect(mocks.listRecipeShareLinks).toHaveBeenCalledTimes(2));
  });

  it("says so without links", async () => {
    mocks.listRecipeShareLinks.mockResolvedValue([]);
    render(<ShareLinks recipeId="r1" />);
    expect(await screen.findByText("No links yet.")).toBeTruthy();
  });

  it("offers to try again when the links cannot be loaded", async () => {
    mocks.listRecipeShareLinks.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([link]);
    render(<ShareLinks recipeId="r1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("list", { name: "Links of this recipe" })).toBeTruthy();
  });
});
