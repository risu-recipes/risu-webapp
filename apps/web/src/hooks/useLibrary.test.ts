import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory, makeOverview, makeRecipe } from "../test/recipeFixtures";
import { useLibrary } from "./useLibrary";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  listLibrary: vi.fn(),
  listAllDiscover: vi.fn(),
  getRecipe: vi.fn(),
  live: { changedRecipes: {} as Record<string, number>, recipeResyncs: 0, membership: 0 },
}));

vi.mock("../contexts/authContext", () => ({ useAuth: mocks.useAuth }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("./useCategories", () => ({ useCategories: () => [dinner] }));
vi.mock("../api/library", () => ({ listLibrary: mocks.listLibrary }));
vi.mock("../api/recipes", () => ({ getRecipe: mocks.getRecipe }));
vi.mock("../api/discover", () => ({ listAllDiscover: mocks.listAllDiscover }));

const dinner = makeCategory({ id: "c1", name: "Dinner" });
const summary = makeOverview({ id: "r1", categoryIds: ["c1"], categories: [] });
const stub = { id: "s1", title: "Salad", owner: { id: "u2", displayName: "Anna" }, available: false as const, savedAt: "2026-01-01T00:00:00Z" };

const auth = (id?: string, isLoading = false) => ({ user: id ? { id } : null, isLoading });

describe("useLibrary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.live.changedRecipes = {};
    mocks.live.recipeResyncs = 0;
    mocks.live.membership = 0;
    mocks.useAuth.mockReturnValue(auth("u1"));
    mocks.listLibrary.mockResolvedValue({ recipes: [summary], stubs: [stub] });
    mocks.listAllDiscover.mockResolvedValue([summary]);
  });

  it("loads the own and saved recipes of a user, with their categories, and the stubs apart", async () => {
    const { result } = renderHook(() => useLibrary());
    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.recipes).toEqual([{ ...summary, categories: [dinner] }]);
    expect(result.current.stubs).toEqual([stub]);
    expect(mocks.listAllDiscover).not.toHaveBeenCalled();
  });

  it("loads the public recipes for a visitor, without stubs", async () => {
    mocks.useAuth.mockReturnValue(auth());
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(mocks.listAllDiscover).toHaveBeenCalledTimes(1);
    expect(result.current.stubs).toEqual([]);
  });

  it("waits until the session is known", async () => {
    mocks.useAuth.mockReturnValue(auth(undefined, true));
    const { result } = renderHook(() => useLibrary());
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(result.current.isLoading).toBe(true);
    expect(mocks.listLibrary).not.toHaveBeenCalled();
    expect(mocks.listAllDiscover).not.toHaveBeenCalled();
  });

  it("replaces only the entry of a recipe that changed, without loading the list again", async () => {
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mocks.getRecipe.mockResolvedValue(makeRecipe({ id: "r1", title: "Stew", categoryIds: ["c1"] }));
    mocks.live.changedRecipes = { r1: 1 };
    rerender();
    await waitFor(() => expect(result.current.recipes[0].title).toBe("Stew"));
    expect(result.current.recipes[0].categories).toEqual([dinner]);
    expect(result.current.recipes[0]).not.toHaveProperty("stepCategories");
    expect(mocks.getRecipe).toHaveBeenCalledWith("r1");
    expect(mocks.listLibrary).toHaveBeenCalledTimes(1);
  });

  it("loads the list again for a recipe it does not hold (new, or newly shared)", async () => {
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mocks.live.changedRecipes = { other: 1 };
    rerender();
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(2));
    expect(mocks.getRecipe).not.toHaveBeenCalled();
  });

  it("loads the list again when the changed recipe cannot be read any more", async () => {
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mocks.getRecipe.mockRejectedValue(new Error("404"));
    mocks.live.changedRecipes = { r1: 1 };
    rerender();
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(2));
  });

  it("loads the list again when changes may have been missed", async () => {
    const { rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(1));
    mocks.live.recipeResyncs = 1;
    rerender();
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(2));
  });

  it("reloads when the viewer joined or left a household", async () => {
    const { rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(1));
    mocks.live.membership = 1;
    rerender();
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(2));
  });

  it("reports an error and retries", async () => {
    mocks.listLibrary.mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isError).toBe(true));
    result.current.retry();
    await waitFor(() => expect(result.current.recipes).toHaveLength(1));
    expect(result.current.isError).toBe(false);
  });
});
