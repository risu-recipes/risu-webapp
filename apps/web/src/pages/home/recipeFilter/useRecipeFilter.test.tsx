import type { Label } from "@risu/shared/label";
import type { ReactNode } from "react";
import type { RecipeCategory, RecipeOverview } from "../../../models/recipe";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory, makeOverview } from "../../../test/recipeFixtures";
import { RecipeSortTypes } from "../../../utils/recipeUtils/sortUtils";
import { useRecipeFilter } from "./useRecipeFilter";

const recipe = (id: string, patch: Partial<RecipeOverview> = {}): RecipeOverview => makeOverview({ id, title: id, ...patch });

const recipes = [
  recipe("Banana cake", { createdAt: "2026-01-01T00:00:00Z", categoryIds: ["c1"] }),
  recipe("Apple pie", { createdAt: "2026-03-01T00:00:00Z", categoryIds: ["c1"] }),
  recipe("Carrot soup", { createdAt: "2026-02-01T00:00:00Z", categoryIds: ["c2"] }),
];
const categories: RecipeCategory[] = [
  makeCategory({ id: "c1", name: "Dessert" }),
  makeCategory({ id: "c2", name: "Dinner" }),
];

const labels = [{ id: "l1", text: "To try", color: "mint", icon: "flag", position: 0 }] as const;

const renderFilter = (initialUrl = "/", offer?: Parameters<typeof useRecipeFilter>[4], filterLabels: Label[] = [...labels]) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[initialUrl]}>{children}</MemoryRouter>
  );
  return renderHook(
    () => ({
      filter: useRecipeFilter(recipes, categories, filterLabels, undefined, offer),
      search: useLocation().search,
      navigate: useNavigate(),
    }),
    { wrapper }
  );
};

const titles = (result: RecipeOverview[]) => result.map((r) => r.title);

describe("useRecipeFilter", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("takes filter, sort and search text from the URL", () => {
    const { result } = renderFilter("/?q=cake&categories=c1&sort=title&order=asc");
    expect(result.current.filter.filter).toMatchObject({ search: "cake", categories: ["c1"] });
    expect(result.current.filter.sort).toEqual({ type: RecipeSortTypes.title, direction: true });
    expect(result.current.filter.searchText).toBe("cake");
    expect(titles(result.current.filter.result)).toEqual(["Banana cake"]);
  });

  it("lets a visitor see the whole list with a shared address that filters by label and visibility", () => {
    const { result } = renderFilter("/?labels=l1&visibility=private", { labels: false, visibility: false, source: false }, []);
    expect(result.current.filter.filter).toMatchObject({ labels: [], visibility: "any" });
    expect(result.current.filter.result).toHaveLength(3);
  });

  it("keeps the labels while they still load", () => {
    const { result } = renderFilter("/?labels=l1", { labels: true, visibility: true, source: true }, []);
    expect(result.current.filter.filter.labels).toEqual(["l1"]);
  });

  it("sorts newest first by default", () => {
    const { result } = renderFilter();
    expect(titles(result.current.filter.result)).toEqual([
      "Apple pie",
      "Carrot soup",
      "Banana cake",
    ]);
  });

  it("shows typed text at once but writes it to the URL after 250 ms", () => {
    const { result } = renderFilter();
    act(() => result.current.filter.setSearchText("app"));
    expect(result.current.filter.searchText).toBe("app");
    expect(result.current.search).toBe("");

    act(() => {
      vi.advanceTimersByTime(249);
    });
    expect(result.current.search).toBe("");

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current.search).toBe("?q=app");
    expect(titles(result.current.filter.result)).toEqual(["Apple pie"]);
  });

  it("writes only the last text when typing continues", () => {
    const { result } = renderFilter();
    act(() => result.current.filter.setSearchText("a"));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    act(() => result.current.filter.setSearchText("ap"));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current.search).toBe("");
    act(() => {
      vi.advanceTimersByTime(50);
    });
    expect(result.current.search).toBe("?q=ap");
  });

  it("keeps other URL options when the search text is written", () => {
    const { result } = renderFilter("/?time=30&sort=rating");
    act(() => result.current.filter.setSearchText("soup"));
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(new URLSearchParams(result.current.search).toString()).toBe(
      "q=soup&time=30&sort=rating"
    );
  });

  it("replaces the typed text when the URL changes from outside", () => {
    const { result } = renderFilter("/?q=cake");
    act(() => result.current.filter.setSearchText("typing"));
    act(() => result.current.navigate("/?q=soup"));
    expect(result.current.filter.searchText).toBe("soup");
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(result.current.search).toBe("?q=soup");
  });

  it("writes a filter change into the URL, together with the typed text", () => {
    const { result } = renderFilter();
    act(() => result.current.filter.setSearchText("pie"));
    act(() =>
      result.current.filter.setFilter({ ...result.current.filter.filter, time: "60" })
    );
    expect(new URLSearchParams(result.current.search).toString()).toBe("q=pie&time=60");
  });

  it("writes a sort change and keeps the filter", () => {
    const { result } = renderFilter("/?time=60");
    act(() =>
      result.current.filter.setSort({ type: RecipeSortTypes.title, direction: true })
    );
    expect(new URLSearchParams(result.current.search).toString()).toBe(
      "time=60&sort=title&order=asc"
    );
  });

  it("reset clears options and sort but keeps search and category", () => {
    const { result } = renderFilter(
      "/?q=cake&categories=c1&time=30&difficulty=easy&sort=title&order=asc"
    );
    act(() => result.current.filter.reset());
    expect(new URLSearchParams(result.current.search).toString()).toBe("q=cake&categories=c1");
    expect(result.current.filter.filter).toMatchObject({
      search: "cake",
      categories: ["c1"],
      time: "any",
      difficulty: "any",
    });
  });

  it("reads labels from the URL, drops unknown ones and clears them on reset", () => {
    const { result } = renderFilter("/?labels=l1,nope");
    expect(result.current.filter.filter.labels).toEqual(["l1"]);
    act(() => result.current.filter.reset());
    expect(result.current.search).toBe("");
  });

  it("ignores categories that do not exist", () => {
    const { result } = renderFilter("/?categories=nope");
    expect(result.current.filter.filter.categories).toEqual([]);
    expect(result.current.filter.result).toHaveLength(3);
  });
});
