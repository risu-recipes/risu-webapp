import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCollection } from "@/test/collectionFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { useCollectionActions } from "./useCollectionActions";

const mocks = vi.hoisted(() => ({
  deleteCollection: vi.fn(),
  saveCollection: vi.fn(),
  unsaveCollection: vi.fn(),
  updateCollection: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/collections", () => mocks);
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const collection = makeCollection({ recipes: [makeOverview({ id: "r1" }), makeOverview({ id: "r2" })], unavailableRecipeIds: ["gone"] });

const render = () => {
  const onChanged = vi.fn();
  return { onChanged, ...renderHookWithProviders(() => useCollectionActions(collection, onChanged), { route: "/collections/c1" }) };
};

describe("useCollectionActions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("adds recipes in one request, in the order they were picked, and loads the collection again also when it fails", async () => {
    const { result, onChanged } = render();
    await act(() => result.current.addRecipes(["r4", "r3"]));
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { recipes: { add: ["r4", "r3"] } });
    expect(mocks.toast.success).toHaveBeenCalledWith("2 recipes added");
    mocks.updateCollection.mockRejectedValueOnce(new ApiRequestError(404, "recipes_gone", "x"));
    await act(() => result.current.addRecipes(["r5"]));
    expect(mocks.toast.danger).toHaveBeenCalledWith("One of these recipes is gone. Nothing was changed.");
    expect(onChanged).toHaveBeenCalledTimes(2);
  });

  it("takes out what the owner cannot open anymore", async () => {
    const { result, onChanged } = render();
    await act(() => result.current.removeUnavailable());
    expect(mocks.updateCollection).toHaveBeenCalledWith("c1", { recipes: { remove: ["gone"] } });
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("leaves for the list of collections once it is deleted, and stays when that fails", async () => {
    mocks.deleteCollection.mockRejectedValueOnce(new Error("Offline"));
    const { result, router, onChanged } = render();
    await act(() => result.current.delete());
    expect(router.state.location.pathname).toBe("/collections/c1");
    await act(() => result.current.delete());
    expect(router.state.location.pathname + router.state.location.search).toBe("/?view=collections");
    expect(onChanged).not.toHaveBeenCalled();
  });
});
