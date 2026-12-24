import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory, makeOverview, makeRecipe } from "../test/recipeFixtures";
import { forgetLibrary, rememberRecipe } from "../utils/recipeUtils/rememberedLibrary";
import { useLibrary } from "./useLibrary";

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  listLibrary: vi.fn(),
  listAllDiscover: vi.fn(),
  getRecipe: vi.fn(),
  live: { changedRecipes: {} as Record<string, number>, recipeResyncs: 0, membership: 0, deletedRecipeIds: null as string[] | null },
}));

vi.mock("../contexts/authContext", () => ({ useAuth: mocks.useAuth }));
vi.mock("../contexts/liveContext", () => ({ useLive: () => mocks.live }));
vi.mock("./useCategories", () => ({ useCategories: () => categories }));
vi.mock("../api/library", () => ({ listLibrary: mocks.listLibrary }));
vi.mock("../api/recipes", () => ({ getRecipe: mocks.getRecipe }));
vi.mock("../api/discover", () => ({ listAllDiscover: mocks.listAllDiscover }));

const dinner = makeCategory({ id: "c1", name: "Dinner" });
const categories = [dinner];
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
    mocks.live.deletedRecipeIds = null;
    forgetLibrary();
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

  it("ignores an answer about one recipe from before the list was loaded again", async () => {
    const other = makeOverview({ id: "r2", title: "Rice" });
    mocks.listLibrary.mockImplementation(async () => ({ recipes: [{ ...summary }, { ...other }], stubs: [] }));
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    let answerFirst = (_: unknown) => {};
    mocks.getRecipe.mockImplementationOnce(() => new Promise((resolve) => {
      answerFirst = resolve;
    }));
    mocks.live.changedRecipes = { r1: 1 };
    rerender();
    mocks.listLibrary.mockResolvedValue({ recipes: [summary, other], stubs: [stub] });
    mocks.live.recipeResyncs = 1;
    rerender();
    await waitFor(() => expect(result.current.stubs).toHaveLength(1));
    mocks.getRecipe.mockResolvedValue(makeRecipe({ id: "r2", title: "Fried rice" }));
    mocks.live.changedRecipes = { r1: 1, r2: 1 };
    rerender();
    await waitFor(() => expect(result.current.recipes[1].title).toBe("Fried rice"));
    await act(async () => answerFirst(makeRecipe({ id: "r1", title: "Old answer" })));
    expect(result.current.recipes.map(({ title }) => title)).toEqual([summary.title, "Fried rice"]);
  });

  it("loads the list again for a recipe it does not hold (new, or newly shared)", async () => {
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mocks.live.changedRecipes = { other: 1 };
    rerender();
    await waitFor(() => expect(mocks.listLibrary).toHaveBeenCalledTimes(2));
    expect(mocks.getRecipe).not.toHaveBeenCalled();
  });

  it("loads the list at most twice more for 50 new recipes in a row", async () => {
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    vi.useFakeTimers();
    try {
      for (let count = 1; count <= 50; count++) {
        mocks.live.changedRecipes = { ...mocks.live.changedRecipes, [`new${count}`]: 1 };
        rerender();
        await act(() => vi.advanceTimersByTimeAsync(60));
      }
      await act(() => vi.advanceTimersByTimeAsync(5000));
    } finally {
      vi.useRealTimers();
    }
    expect(mocks.listLibrary.mock.calls.length).toBeGreaterThan(1);
    expect(mocks.listLibrary.mock.calls.length).toBeLessThanOrEqual(3);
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

  it("drops a deleted recipe at once", async () => {
    const { result, rerender } = renderHook(() => useLibrary());
    await waitFor(() => expect(result.current.recipes).toHaveLength(1));
    mocks.live.deletedRecipeIds = ["r1"];
    rerender();
    expect(result.current.recipes).toEqual([]);
  });

  describe("when the list was loaded before in this session", () => {
    let answer: (library: unknown) => void;
    const second = makeOverview({ id: "r2", categoryIds: [], categories: [] });

    beforeEach(async () => {
      const first = renderHook(() => useLibrary());
      await waitFor(() => expect(first.result.current.recipes).toHaveLength(1));
      first.unmount();
      mocks.listLibrary.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    });

    it("shows it at once and takes over what changed meanwhile", async () => {
      const { result } = renderHook(() => useLibrary());
      expect(result.current.isLoading).toBe(false);
      expect(result.current.recipes.map(({ id }) => id)).toEqual(["r1"]);
      expect(result.current.stubs).toEqual([stub]);
      expect(mocks.listLibrary).toHaveBeenCalledTimes(2);
      await act(async () => answer({ recipes: [summary, second], stubs: [] }));
      expect(result.current.recipes.map(({ id }) => id)).toEqual(["r1", "r2"]);
      expect(result.current.stubs).toEqual([]);
    });

    it("keeps the same recipes when nothing changed, so no card is drawn again", async () => {
      const { result } = renderHook(() => useLibrary());
      const before = result.current;
      await act(async () => answer(structuredClone({ recipes: [summary], stubs: [stub] })));
      expect(result.current.recipes).toBe(before.recipes);
      expect(result.current.stubs).toBe(before.stubs);
    });

    it("keeps it on screen when loading it again fails", async () => {
      mocks.listLibrary.mockRejectedValue(new Error("offline"));
      const { result } = renderHook(() => useLibrary());
      await act(async () => {});
      expect(result.current.isError).toBe(false);
      expect(result.current.recipes).toHaveLength(1);
    });

    it("does not show it to another person or a visitor", async () => {
      mocks.useAuth.mockReturnValue(auth("u2"));
      expect(renderHook(() => useLibrary()).result.current).toMatchObject({ isLoading: true, recipes: [], stubs: [] });
      mocks.useAuth.mockReturnValue(auth());
      mocks.listAllDiscover.mockReturnValue(new Promise(() => {}));
      expect(renderHook(() => useLibrary()).result.current).toMatchObject({ isLoading: true, recipes: [], stubs: [] });
    });

    it("does not show it after the viewer joined or left a household", async () => {
      mocks.live.membership = 1;
      const { result } = renderHook(() => useLibrary());
      expect(result.current).toMatchObject({ isLoading: true, recipes: [] });
      await act(async () => answer({ recipes: [second], stubs: [] }));
      expect(result.current.recipes.map(({ id }) => id)).toEqual(["r2"]);
    });

    it("shows an entry that changed on another device as it is now when one comes back", async () => {
      mocks.listLibrary.mockResolvedValue({ recipes: [summary, second], stubs: [] });
      const list = renderHook(() => useLibrary());
      await waitFor(() => expect(list.result.current.recipes).toHaveLength(2));
      mocks.getRecipe.mockImplementation(async (id: string) => makeRecipe({ id, title: `New ${id}` }));
      mocks.live.changedRecipes = { r1: 1, r2: 1 };
      list.rerender();
      const titles = ["New r1", "New r2"];
      await waitFor(() => expect(list.result.current.recipes.map(({ title }) => title)).toEqual(titles));
      list.unmount();
      mocks.listLibrary.mockReturnValue(new Promise(() => {}));
      expect(renderHook(() => useLibrary()).result.current.recipes.map(({ title }) => title)).toEqual(titles);
    });

    it("shows two changes while it is still loaded again", async () => {
      rememberRecipe(makeRecipe({ id: "r2", title: "Added" }), "u1");
      const { result, rerender } = renderHook(() => useLibrary());
      expect(result.current.recipes.map(({ id }) => id)).toEqual(["r2", "r1"]);
      mocks.getRecipe.mockImplementation(async (id: string) => makeRecipe({ id, title: `New ${id}` }));
      mocks.live.changedRecipes = { r1: 1, r2: 1 };
      rerender();
      await waitFor(() => expect(result.current.recipes.map(({ title }) => title)).toEqual(["New r2", "New r1"]));
    });

    it("loads as for the first time when the list was empty, so nobody reads that there are no recipes after adding one", async () => {
      mocks.listLibrary.mockResolvedValue({ recipes: [], stubs: [] });
      const empty = renderHook(() => useLibrary());
      await waitFor(() => expect(empty.result.current.recipes).toEqual([]));
      expect(empty.result.current.isLoading).toBe(false);
      empty.unmount();
      mocks.listLibrary.mockReturnValue(new Promise(() => {}));
      expect(renderHook(() => useLibrary()).result.current.isLoading).toBe(true);
    });

    it("waits until the session is known", () => {
      mocks.useAuth.mockReturnValue(auth(undefined, true));
      expect(renderHook(() => useLibrary()).result.current).toMatchObject({ isLoading: true, recipes: [] });
    });
  });
});
