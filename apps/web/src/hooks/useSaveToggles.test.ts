import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSaveToggles } from "./useSaveToggles";

const mocks = vi.hoisted(() => ({
  saveRecipe: vi.fn(),
  unsaveRecipe: vi.fn(),
  saveCollection: vi.fn(),
  unsaveCollection: vi.fn(),
}));

vi.mock("../api/saved", () => ({ saveRecipe: mocks.saveRecipe, unsaveRecipe: mocks.unsaveRecipe }));
vi.mock("../api/collections", () => ({ saveCollection: mocks.saveCollection, unsaveCollection: mocks.unsaveCollection }));

describe("useSaveToggles", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const fn of Object.values(mocks)) fn.mockResolvedValue(undefined);
  });

  it("saves a recipe and remembers it over the loaded value", async () => {
    const { result } = renderHook(() => useSaveToggles());
    expect(result.current.isRecipeSaved("r1", false)).toBe(false);
    await act(() => result.current.toggleRecipe("r1", false));
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    expect(result.current.isRecipeSaved("r1", false)).toBe(true);
    await act(() => result.current.toggleRecipe("r1", true));
    expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
    expect(result.current.isRecipeSaved("r1", true)).toBe(false);
  });

  it("keeps recipes and collections with the same id apart", async () => {
    const { result } = renderHook(() => useSaveToggles());
    await act(() => result.current.toggleCollection("x", false));
    expect(mocks.saveCollection).toHaveBeenCalledWith("x");
    expect(result.current.isCollectionSaved("x", false)).toBe(true);
    expect(result.current.isRecipeSaved("x", false)).toBe(false);
  });

  it("keeps the old state when saving fails", async () => {
    mocks.saveRecipe.mockRejectedValue(new Error("down"));
    const { result } = renderHook(() => useSaveToggles());
    await act(() => result.current.toggleRecipe("r1", false));
    expect(result.current.isRecipeSaved("r1", false)).toBe(false);
  });
});
