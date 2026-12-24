import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../api/client";
import { makeOverview, makeRecipe } from "../test/recipeFixtures";
import { forgetLibrary, loadLibrary, rememberedLibrary } from "../utils/recipeUtils/rememberedLibrary";
import { recipeErrorOf, useRecipe } from "./useRecipe";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  getRecipe: vi.fn(),
  live: { recipes: 0, changedRecipes: {} as Record<string, number>, recipeResyncs: 0 },
}));

vi.mock("../contexts/authContext", () => ({ useAuth: mocks.useAuth }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("./useCategories", () => ({ useCategories: () => [] }));
vi.mock("../api/library", () => ({ listLibrary: async () => ({ recipes: [makeOverview({ id: "r1", title: "Old title" })], stubs: [] }) }));
vi.mock("../api/recipes", () => ({ getRecipe: mocks.getRecipe }));

const auth = (patch: { id?: string; isLoading?: boolean } = {}) => ({
  user: patch.id ? { id: patch.id } : null,
  isLoading: patch.isLoading ?? false,
});

const recipe = makeRecipe({ id: "r1", title: "Soup" });
const failure = (status: number) => new ApiRequestError(status, "x", "failed");

describe("recipeErrorOf", () => {
  it("tells a visitor to log in for anything they may not see", () => {
    expect(recipeErrorOf(failure(404), false)).toBe("private");
    expect(recipeErrorOf(failure(401), false)).toBe("private");
  });

  it("reports a recipe a signed-in user can't open as not found, as the API does not say more", () => {
    expect(recipeErrorOf(failure(404), true)).toBe("not-found");
    expect(recipeErrorOf(failure(403), true)).toBe("private");
  });

  it("reports everything else as failed", () => {
    expect(recipeErrorOf(failure(500), true)).toBe("failed");
    expect(recipeErrorOf(new Error("offline"), true)).toBe("failed");
  });
});

describe("useRecipe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.useAuth.mockReturnValue(auth());
    mocks.live.recipes = 0;
    mocks.live.changedRecipes = {};
    mocks.live.recipeResyncs = 0;
  });

  it("loads the recipe", async () => {
    mocks.getRecipe.mockResolvedValue(recipe);
    const { result } = renderHook(() => useRecipe("r1"));
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.recipe).toEqual({ ...recipe, categories: [] });
    expect(result.current.error).toBeNull();
    expect(mocks.getRecipe).toHaveBeenCalledWith("r1");
  });

  it("waits while the auth state is loading, then loads", async () => {
    mocks.useAuth.mockReturnValue(auth({ isLoading: true }));
    mocks.getRecipe.mockResolvedValue(recipe);
    const { result, rerender } = renderHook(() => useRecipe("r1"));
    expect(result.current.isLoading).toBe(true);
    expect(mocks.getRecipe).not.toHaveBeenCalled();

    mocks.useAuth.mockReturnValue(auth({ id: "u1" }));
    rerender();
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));
    expect(mocks.getRecipe).toHaveBeenCalledTimes(1);
  });

  it("reports a missing recipe as not-found for a signed-in user", async () => {
    mocks.useAuth.mockReturnValue(auth({ id: "u1" }));
    mocks.getRecipe.mockRejectedValue(failure(404));
    const { result } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.error).toBe("not-found"));
    expect(result.current.recipe).toBeNull();
  });

  it("reports not-found without a request for an empty id", async () => {
    const { result } = renderHook(() => useRecipe(""));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.error).toBe("not-found");
    expect(mocks.getRecipe).not.toHaveBeenCalled();
  });

  it("reports a recipe hidden from a visitor as private", async () => {
    mocks.getRecipe.mockRejectedValue(failure(404));
    const { result } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.error).toBe("private"));
    expect(result.current.recipe).toBeNull();
  });

  it("reports other errors as failed and loads again on retry", async () => {
    mocks.getRecipe.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(recipe);
    const { result } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.error).toBe("failed"));

    result.current.retry();
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));
    expect(result.current.error).toBeNull();
  });

  it("loads again when the viewer changes", async () => {
    mocks.getRecipe.mockRejectedValueOnce(failure(404)).mockResolvedValueOnce(recipe);
    const { result, rerender } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.error).toBe("private"));

    mocks.useAuth.mockReturnValue(auth({ id: "u1" }));
    rerender();
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));
    expect(mocks.getRecipe).toHaveBeenCalledTimes(2);
  });

  it("loads again when the recipe changed on another device", async () => {
    mocks.getRecipe.mockResolvedValue(recipe);
    const { rerender } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(mocks.getRecipe).toHaveBeenCalledTimes(1));
    mocks.live.changedRecipes = { r1: 1 };
    rerender();
    await waitFor(() => expect(mocks.getRecipe).toHaveBeenCalledTimes(2));
  });

  it("stays as it is when another recipe changed", async () => {
    mocks.getRecipe.mockResolvedValue(recipe);
    const { result, rerender } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));
    mocks.live.recipes = 1;
    mocks.live.changedRecipes = { other: 1 };
    rerender();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mocks.getRecipe).toHaveBeenCalledTimes(1);
  });

  it("loads again when the channel cannot say which recipe changed", async () => {
    mocks.getRecipe.mockResolvedValue(recipe);
    const { rerender } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(mocks.getRecipe).toHaveBeenCalledTimes(1));
    mocks.live.recipeResyncs = 1;
    rerender();
    await waitFor(() => expect(mocks.getRecipe).toHaveBeenCalledTimes(2));
  });

  it("reloads on request and keeps showing the recipe meanwhile", async () => {
    mocks.getRecipe.mockResolvedValue(recipe);
    const { result } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));

    mocks.getRecipe.mockResolvedValue({ ...recipe, title: "Stew" });
    act(() => result.current.reload());
    expect(result.current.recipe?.title).toBe("Soup");
    await waitFor(() => expect(result.current.recipe?.title).toBe("Stew"));
  });

  it("reports a recipe that was deleted while it was open as not found", async () => {
    mocks.useAuth.mockReturnValue(auth({ id: "u1" }));
    mocks.getRecipe.mockResolvedValueOnce(recipe).mockRejectedValue(failure(404));
    const { result, rerender } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));
    mocks.live.changedRecipes = { r1: 1 };
    rerender();
    await waitFor(() => expect(result.current.error).toBe("not-found"));
  });

  it("puts the recipe into the remembered list, so the list one goes back to is not out of date", async () => {
    forgetLibrary();
    await loadLibrary({ userId: "u1", membership: 0 });
    mocks.useAuth.mockReturnValue(auth({ id: "u1" }));
    mocks.getRecipe.mockResolvedValue(recipe);
    const { result } = renderHook(() => useRecipe("r1"));
    await waitFor(() => expect(result.current.recipe?.id).toBe("r1"));
    expect(rememberedLibrary({ userId: "u1", membership: 0 })?.recipes[0]?.title).toBe("Soup");
  });
});
