import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { makeRecipe } from "../../../test/recipeFixtures";
import { useRecipeActions } from "./useRecipeActions";

const mocks = vi.hoisted(() => ({
  updateRecipe: vi.fn(),
  setRecipeLabels: vi.fn(),
  saveBlob: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/recipes", () => ({ updateRecipe: mocks.updateRecipe, setRecipeLabels: mocks.setRecipeLabels }));
vi.mock("../../../utils/download/saveBlob", () => ({ saveBlob: mocks.saveBlob }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const recipe = makeRecipe({ id: "r1", title: "Soup", visibility: "private" });

describe("useRecipeActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.updateRecipe.mockResolvedValue(recipe);
    mocks.setRecipeLabels.mockResolvedValue(recipe);
  });

  it("saves the whole recipe with its new visibility", async () => {
    const onChanged = vi.fn();
    const { result } = renderHook(() => useRecipeActions(recipe, onChanged));
    await act(() => result.current.changeVisibility("household"));
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ title: "Soup", visibility: "household" }), recipe.updatedAt);
    expect(onChanged).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith("Visibility changed");
  });

  it("tells when a change could not be saved and does not reload", async () => {
    mocks.updateRecipe.mockRejectedValue(new ApiRequestError(500, "x", "failed"));
    const onChanged = vi.fn();
    const { result } = renderHook(() => useRecipeActions(recipe, onChanged));
    await act(() => result.current.changeVisibility("public"));
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not save the change.");
    expect(onChanged).not.toHaveBeenCalled();
  });

  it("says so when the recipe changed somewhere else in the meantime", async () => {
    mocks.updateRecipe.mockRejectedValue(new ApiRequestError(409, "recipe_changed", "changed"));
    const { result } = renderHook(() => useRecipeActions(recipe, vi.fn()));
    await act(() => result.current.changeVisibility("public"));
    expect(mocks.toast.danger).toHaveBeenCalledWith("This recipe was just changed somewhere else. Reload the page and try again.");
  });

  it("sets the viewer's labels", async () => {
    const onChanged = vi.fn();
    const { result } = renderHook(() => useRecipeActions(recipe, onChanged));
    await act(() => result.current.changeLabels(["l1", "l2"]));
    expect(mocks.setRecipeLabels).toHaveBeenCalledWith("r1", ["l1", "l2"]);
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows new labels at once and keeps them until the reloaded recipe has them", async () => {
    const { result, rerender } = renderHook(({ current }) => useRecipeActions(current, vi.fn()), { initialProps: { current: recipe } });
    await act(() => result.current.changeLabels(["l1"]));
    expect(result.current.labelIds).toEqual(["l1"]);
    await act(() => result.current.changeLabels([...result.current.labelIds, "l2"]));
    expect(mocks.setRecipeLabels).toHaveBeenLastCalledWith("r1", ["l1", "l2"]);
    rerender({ current: { ...recipe, labelIds: ["l2", "l1"] } });
    expect(result.current.labelIds).toEqual(["l2", "l1"]);
    rerender({ current: { ...recipe, labelIds: ["l3"] } });
    expect(result.current.labelIds).toEqual(["l3"]);
  });

  it("goes back to the saved labels when a change fails", async () => {
    mocks.setRecipeLabels.mockRejectedValue(new ApiRequestError(500, "x", "failed"));
    const { result } = renderHook(() => useRecipeActions({ ...recipe, labelIds: ["l1"] }, vi.fn()));
    await act(() => result.current.changeLabels(["l1", "l2"]));
    expect(result.current.labelIds).toEqual(["l1"]);
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not save the change.");
  });

  it("downloads the recipe as JSON", async () => {
    const { result } = renderHook(() => useRecipeActions(recipe, vi.fn()));
    result.current.exportJson();
    const [blob, name] = mocks.saveBlob.mock.calls[0] as [Blob, string];
    expect(name).toBe("Soup.json");
    expect(JSON.parse(await blob.text())).toEqual(JSON.parse(JSON.stringify(recipe)));
  });
});
