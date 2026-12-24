import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRecipeCollections } from "./useRecipeCollections";

const mocks = vi.hoisted(() => ({
  listRecipeCollections: vi.fn(),
  createCollection: vi.fn(),
  addCollectionRecipe: vi.fn(),
  removeCollectionRecipe: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/api/collections", () => mocks);
vi.mock("@heroui/react", () => ({ toast: mocks.toast }));

const winter = { id: "c1", name: "Winter", contains: false };

async function renderLoaded() {
  const view = renderHook(() => useRecipeCollections("r1"));
  await waitFor(() => expect(view.result.current.isLoading).toBe(false));
  return { ...view, contains: () => view.result.current.collections[0]!.contains };
}

describe("useRecipeCollections", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listRecipeCollections.mockResolvedValue([winter]);
    mocks.addCollectionRecipe.mockResolvedValue(undefined);
    mocks.removeCollectionRecipe.mockResolvedValue(undefined);
  });

  it("shows a tick at once, and reads the collections again when it is saved", async () => {
    const { result, contains } = await renderLoaded();
    let save: () => void = () => {};
    mocks.addCollectionRecipe.mockReturnValue(new Promise<void>((resolve) => (save = resolve)));
    act(() => void result.current.toggle(winter as never));
    expect(contains()).toBe(true);
    mocks.listRecipeCollections.mockResolvedValue([{ ...winter, contains: true }]);
    await act(async () => save());
    expect(mocks.listRecipeCollections).toHaveBeenCalledTimes(2);
    expect(contains()).toBe(true);
  });

  it("takes a tick back when it cannot be saved", async () => {
    const { result, contains } = await renderLoaded();
    mocks.addCollectionRecipe.mockRejectedValue(new Error("Offline"));
    await act(() => result.current.toggle(winter as never));
    expect(contains()).toBe(false);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Offline");
  });

  it("ignores a second press while the first is being saved", async () => {
    const { result } = await renderLoaded();
    mocks.addCollectionRecipe.mockReturnValue(new Promise(() => {}));
    act(() => void result.current.toggle(winter as never));
    act(() => void result.current.toggle(winter as never));
    expect(mocks.addCollectionRecipe).toHaveBeenCalledTimes(1);
    expect(mocks.removeCollectionRecipe).not.toHaveBeenCalled();
  });

  it("uses the collection of a first try whose recipe could not be added, instead of making it twice", async () => {
    const { result } = await renderLoaded();
    mocks.createCollection.mockResolvedValue({ id: "c2" });
    mocks.addCollectionRecipe.mockRejectedValueOnce(new Error("Offline"));
    await act(async () => expect(await result.current.createAndAdd("Summer")).toBe(false));
    await act(async () => expect(await result.current.createAndAdd("Summer")).toBe(true));
    expect(mocks.createCollection).toHaveBeenCalledTimes(1);
    expect(mocks.addCollectionRecipe).toHaveBeenLastCalledWith("c2", "r1");
    // Done with it: the same name again is a new collection
    await act(async () => void (await result.current.createAndAdd("Summer")));
    expect(mocks.createCollection).toHaveBeenCalledTimes(2);
  });
});
