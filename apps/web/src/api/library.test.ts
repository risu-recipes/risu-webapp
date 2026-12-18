import { beforeEach, describe, expect, it, vi } from "vitest";
import { listLibrary } from "./library";

const mocks = vi.hoisted(() => ({ request: vi.fn(), listAllRecipes: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));
vi.mock("./recipes", () => ({ listAllRecipes: mocks.listAllRecipes }));

const stub = { id: "s1", available: false };

describe("listLibrary", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads every page of the own and saved recipes and adds the household's, each recipe once", async () => {
    mocks.request
      .mockResolvedValueOnce({ items: [{ id: "a" }, { id: "b" }], total: 4, page: 1, pageSize: 2 })
      .mockResolvedValueOnce({ items: [{ id: "c" }, stub], total: 4, page: 2, pageSize: 2 });
    mocks.listAllRecipes.mockResolvedValue([{ id: "b" }, { id: "d" }]);
    const { recipes, stubs } = await listLibrary();
    expect(recipes.map((recipe) => recipe.id)).toEqual(["a", "b", "c", "d"]);
    expect(stubs).toEqual([stub]);
    expect(mocks.request.mock.calls[1][1].query).toMatchObject({ scope: "all", page: 2, pageSize: 200 });
    expect(mocks.listAllRecipes).toHaveBeenCalledWith(["household"]);
  });
});
