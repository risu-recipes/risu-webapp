import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeOverview } from "../../test/recipeFixtures";
import { useCookResults } from "./useCookResults";

const mocks = vi.hoisted(() => ({ getCookResults: vi.fn() }));

vi.mock("../../api/cook", () => ({ getCookResults: mocks.getCookResults }));

const results = (title: string) => ({ ready: [{ recipe: makeOverview({ id: title, title }), uses: ["egg"], missing: [] }], almost: [], twoMissing: [] });

describe("useCookResults", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCookResults.mockResolvedValue(results("Omelette"));
  });

  it("loads again when the refresh key changes (staples saved, a recipe or the household changed), keeping the last results meanwhile", async () => {
    const { result, rerender } = renderHook(({ key }) => useCookResults(["egg"], "mine", null, key), { initialProps: { key: 0 } });
    await waitFor(() => expect(result.current.results?.ready[0].recipe.title).toBe("Omelette"));
    mocks.getCookResults.mockResolvedValue(results("Frittata"));
    rerender({ key: 1 });
    expect(result.current.results?.ready[0].recipe.title).toBe("Omelette");
    await waitFor(() => expect(result.current.results?.ready[0].recipe.title).toBe("Frittata"));
    expect(mocks.getCookResults).toHaveBeenCalledTimes(2);
  });

  it("has nothing to show while the first search after no foods loads", async () => {
    const { result, rerender } = renderHook(({ foods }) => useCookResults(foods, "mine", null), { initialProps: { foods: [] as string[] } });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    mocks.getCookResults.mockReturnValue(new Promise(() => {}));
    rerender({ foods: ["egg"] });
    expect(result.current.results).toBeUndefined();
  });
});
