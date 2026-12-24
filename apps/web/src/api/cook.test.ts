import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCookResults, getCookSuggestions, getSimilarRecipes, getStaples, saveStaples } from "./cook";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("cook api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({});
  });

  it("asks for recipes with the foods as one list", async () => {
    await getCookResults(["egg", "spinach"], "mine");
    expect(mocks.request).toHaveBeenLastCalledWith("/cook", { query: { foods: "egg,spinach", scope: "mine" } });
  });

  it("asks for recipes like others, with the scope and the limit only when given", async () => {
    await getSimilarRecipes(["r1", "r2"]);
    expect(mocks.request).toHaveBeenLastCalledWith("/cook/similar", { query: { recipes: "r1,r2" } });
    await getSimilarRecipes(["r1"], { scope: "mine", limit: 8 });
    expect(mocks.request).toHaveBeenLastCalledWith("/cook/similar", { query: { recipes: "r1", scope: "mine", limit: 8 } });
  });

  it("reads the foods the recipes use most", async () => {
    await getCookSuggestions();
    expect(mocks.request).toHaveBeenCalledWith("/cook/suggestions");
  });

  it("reads and saves the foods always at home", async () => {
    await getStaples();
    expect(mocks.request).toHaveBeenLastCalledWith("/staples");
    await saveStaples(["salt"]);
    expect(mocks.request).toHaveBeenLastCalledWith("/staples", { method: "PUT", body: { foodIds: ["salt"] } });
  });
});
