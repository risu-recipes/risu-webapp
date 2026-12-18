import { beforeEach, describe, expect, it, vi } from "vitest";
import { listAllRecipes } from "./recipes";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

const summary = (id: string) => ({ id });
const page = (ids: string[], total: number, pageNumber = 1, pageSize = 2) => ({
  items: ids.map(summary),
  total,
  page: pageNumber,
  pageSize,
});

describe("listAllRecipes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads every page of a scope", async () => {
    mocks.request
      .mockResolvedValueOnce(page(["a", "b"], 3, 1))
      .mockResolvedValueOnce(page(["c"], 3, 2));
    const recipes = await listAllRecipes(["mine"]);
    expect(recipes.map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(mocks.request).toHaveBeenCalledTimes(2);
    expect(mocks.request.mock.calls[1][1].query).toMatchObject({ scope: "mine", page: 2, pageSize: 200 });
  });

  it("lists a recipe of two scopes once", async () => {
    mocks.request
      .mockResolvedValueOnce(page(["a", "b"], 2))
      .mockResolvedValueOnce(page(["b", "c"], 2));
    const recipes = await listAllRecipes(["mine", "household"]);
    expect(recipes.map((r) => r.id)).toEqual(["a", "b", "c"]);
  });

  it("stops after one page for an empty scope", async () => {
    mocks.request.mockResolvedValue(page([], 0));
    expect(await listAllRecipes(["public"])).toEqual([]);
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});
