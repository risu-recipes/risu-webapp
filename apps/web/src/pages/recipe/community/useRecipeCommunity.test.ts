import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { makeRecipe } from "../../../test/recipeFixtures";
import { useRecipeCommunity } from "./useRecipeCommunity";

const mocks = vi.hoisted(() => ({
  saveRecipe: vi.fn(),
  unsaveRecipe: vi.fn(),
  copyRecipe: vi.fn(),
  rateRecipe: vi.fn(),
  unrateRecipe: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("../../../api/saved", () => ({ saveRecipe: mocks.saveRecipe, unsaveRecipe: mocks.unsaveRecipe, copyRecipe: mocks.copyRecipe }));
vi.mock("../../../api/ratings", () => ({ rateRecipe: mocks.rateRecipe, unrateRecipe: mocks.unrateRecipe }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const render = (patch: Parameters<typeof makeRecipe>[0] = {}, onChanged = vi.fn()) => {
  const recipe = makeRecipe({ id: "r1", owner: { id: "u2", username: "leo", displayName: "Leo" }, visibility: "public", ...patch });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: ["/recipe/r1"] }, createElement(Routes, null, createElement(Route, { path: "*", element: children })));
  return { onChanged, ...renderHook(() => ({ community: useRecipeCommunity(recipe, onChanged), path: useLocation().pathname }), { wrapper }) };
};

describe("useRecipeCommunity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const fn of [mocks.saveRecipe, mocks.unsaveRecipe, mocks.rateRecipe, mocks.unrateRecipe]) fn.mockResolvedValue(undefined);
    mocks.copyRecipe.mockResolvedValue({ id: "copy1" });
  });

  it("saves a recipe that is not saved yet", async () => {
    const { result, onChanged } = render({ saved: false });
    await act(() => result.current.community.toggleSaved());
    expect(mocks.saveRecipe).toHaveBeenCalledWith("r1");
    expect(onChanged).toHaveBeenCalled();
    expect(mocks.toast.success).toHaveBeenCalledWith("Saved to your recipes");
  });

  it("removes a saved recipe from the saved ones", async () => {
    const { result } = render({ saved: true });
    await act(() => result.current.community.toggleSaved());
    expect(mocks.unsaveRecipe).toHaveBeenCalledWith("r1");
    expect(mocks.saveRecipe).not.toHaveBeenCalled();
  });

  it("opens the copy it makes", async () => {
    const { result } = render();
    await act(() => result.current.community.copy());
    expect(mocks.copyRecipe).toHaveBeenCalledWith("r1");
    expect(result.current.path).toBe("/recipe/copy1");
  });

  it("tells when copying failed and stays on the recipe", async () => {
    mocks.copyRecipe.mockRejectedValue(new ApiRequestError(500, "internal", "x"));
    const { result } = render();
    await act(() => result.current.community.copy());
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not make a copy.");
    expect(result.current.path).toBe("/recipe/r1");
  });

  it("sets or changes the rating", async () => {
    const { result, onChanged } = render({ community: { average: 4, count: 2, mine: 3 } });
    await act(() => result.current.community.rate(5));
    expect(mocks.rateRecipe).toHaveBeenCalledWith("r1", 5);
    expect(onChanged).toHaveBeenCalled();
  });

  it("removes the rating when the same stars are tapped again", async () => {
    const { result } = render({ community: { average: 4, count: 2, mine: 3 } });
    await act(() => result.current.community.rate(3));
    expect(mocks.unrateRecipe).toHaveBeenCalledWith("r1");
    expect(mocks.rateRecipe).not.toHaveBeenCalled();
  });
});
