import { beforeEach, describe, expect, it, vi } from "vitest";
import { addRecipeToList } from "./shoppingList";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("shopping list api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({});
  });

  it("adds a whole recipe, or only some of its lines", async () => {
    await addRecipeToList("r1", 2);
    expect(mocks.request).toHaveBeenLastCalledWith("/shopping-list/recipes", { method: "POST", body: { recipeId: "r1", amountMultiplier: 2 } });
    await addRecipeToList("r1", 1, ["i3"]);
    expect(mocks.request).toHaveBeenLastCalledWith("/shopping-list/recipes", { method: "POST", body: { recipeId: "r1", amountMultiplier: 1, ingredientIds: ["i3"] } });
  });
});
