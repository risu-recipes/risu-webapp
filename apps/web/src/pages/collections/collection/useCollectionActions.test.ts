import { act } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCollection } from "@/test/collectionFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { useCollectionActions } from "./useCollectionActions";

const mocks = vi.hoisted(() => ({
  addCollectionRecipe: vi.fn(),
  deleteCollection: vi.fn(),
  deleteCollectionCover: vi.fn(),
  putCollectionCover: vi.fn(),
  removeCollectionRecipe: vi.fn(),
  reorderCollection: vi.fn(),
  saveCollection: vi.fn(),
  setCollectionVisibility: vi.fn(),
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

  it("sends the whole order after a move, the recipes that cannot be opened last", async () => {
    const { result, onChanged } = render();
    await act(() => result.current.move("r2", "up"));
    expect(mocks.reorderCollection).toHaveBeenCalledWith("c1", ["r2", "r1", "gone"]);
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("says that the collection changed when the server refuses the order, and loads it again", async () => {
    mocks.reorderCollection.mockRejectedValue(new ApiRequestError(400, "validation_failed", "x"));
    const { result, onChanged } = render();
    await act(() => result.current.moveTo("r2", 0));
    expect(mocks.toast.danger).toHaveBeenCalledWith("The collection changed somewhere else. It is up to date now, try again.");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("adds recipes one after the other, and loads the collection again also when one fails", async () => {
    mocks.addCollectionRecipe.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Offline"));
    const { result, onChanged } = render();
    await act(() => result.current.addRecipes(["r3", "r4", "r5"]));
    expect(mocks.addCollectionRecipe.mock.calls).toEqual([["c1", "r3"], ["c1", "r4"]]);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Offline");
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it("changes the picture only when a new one was picked or the own one removed", async () => {
    const { result } = render();
    await act(() => result.current.edit("Winter", ""));
    expect(mocks.putCollectionCover).not.toHaveBeenCalled();
    expect(mocks.deleteCollectionCover).not.toHaveBeenCalled();
    const picture = new Blob(["x"]);
    await act(() => result.current.edit("Winter", "", { set: picture, previewUrl: "blob:x" }));
    expect(mocks.putCollectionCover).toHaveBeenCalledWith("c1", picture);
    await act(() => result.current.edit("Winter", "", "remove"));
    expect(mocks.deleteCollectionCover).toHaveBeenCalledWith("c1");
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
