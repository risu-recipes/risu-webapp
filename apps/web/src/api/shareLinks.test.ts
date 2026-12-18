import { beforeEach, describe, expect, it, vi } from "vitest";
import { createShareLink, getSharedRecipe, listMyShareLinks, listRecipeShareLinks, revokeShareLink } from "./shareLinks";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("share links api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({ items: [{ id: "l1" }] });
  });

  it("creates a link for a recipe", async () => {
    await createShareLink("r1", { expiresInDays: 7 });
    expect(mocks.request).toHaveBeenCalledWith("/recipes/r1/share-links", { method: "POST", body: { expiresInDays: 7 } });
  });

  it("lists the links of a recipe and of the user", async () => {
    expect(await listRecipeShareLinks("r1")).toEqual([{ id: "l1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/recipes/r1/share-links");
    expect(await listMyShareLinks()).toEqual([{ id: "l1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/me/share-links");
  });

  it("revokes one link", async () => {
    await revokeShareLink("r1", "l1");
    expect(mocks.request).toHaveBeenCalledWith("/recipes/r1/share-links/l1", { method: "DELETE" });
  });

  it("reads a shared recipe by its token", async () => {
    await getSharedRecipe("to/ken");
    expect(mocks.request).toHaveBeenCalledWith("/shared/to%2Fken", { signal: undefined });
  });
});
