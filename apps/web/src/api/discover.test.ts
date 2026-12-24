import { beforeEach, describe, expect, it, vi } from "vitest";
import { listAllDiscover } from "./discover";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

const page = (ids: string[], total: number, pageNumber: number) => ({ items: ids.map((id) => ({ id })), total, page: pageNumber, pageSize: 2 });

describe("listAllDiscover", () => {
  beforeEach(() => vi.clearAllMocks());

  it("reads every page from /discover", async () => {
    mocks.request.mockResolvedValueOnce(page(["a", "b"], 3, 1)).mockResolvedValueOnce(page(["c"], 3, 2));
    const recipes = await listAllDiscover();
    expect(recipes.map((recipe) => recipe.id)).toEqual(["a", "b", "c"]);
    expect(mocks.request.mock.calls.map(([path]) => path)).toEqual(["/discover", "/discover"]);
    expect(mocks.request.mock.calls[1][1].query).toMatchObject({ sort: "newest", page: 2, pageSize: 200 });
  });

  it("stops after one page when there is nothing", async () => {
    mocks.request.mockResolvedValue(page([], 0, 1));
    expect(await listAllDiscover()).toEqual([]);
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});
