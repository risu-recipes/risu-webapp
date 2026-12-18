import type { CollectionListItem } from "@risu/shared/collection";
import { describe, expect, it } from "vitest";
import { countSaved, filterByName, filterCollections, isStub, moveId, orderAfterMove } from "./collectionList";

const owner = { id: "me", username: "me", displayName: "Me" };
const leo = { id: "leo", username: "leo", displayName: "Leo" };
const base = { description: "", visibility: "public", recipeCount: 1, coverRecipe: null, createdAt: "", updatedAt: "", saved: false } as const;

const items: CollectionListItem[] = [
  { ...base, id: "a", name: "Weeknight dinners", owner },
  { ...base, id: "b", name: "Summer salads", owner: leo, saved: true },
  { id: "c", name: "Old soups", owner: leo, available: false, savedAt: "" },
];

describe("collection list", () => {
  it("tells stubs apart", () => {
    expect(items.map(isStub)).toEqual([false, false, true]);
  });

  it("filters by source and by name", () => {
    expect(filterCollections(items, "all", "me", "").map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(filterCollections(items, "mine", "me", "").map((item) => item.id)).toEqual(["a"]);
    expect(filterCollections(items, "saved", "me", "").map((item) => item.id)).toEqual(["b", "c"]);
    expect(filterCollections(items, "all", "me", " SALAD ").map((item) => item.id)).toEqual(["b"]);
    expect(countSaved(items, "me")).toBe(2);
  });

  it("filters plain names", () => {
    expect(filterByName([{ name: "Baking" }, { name: "Soups" }], "bak")).toEqual([{ name: "Baking" }]);
    expect(filterByName([{ name: "Baking" }], " ")).toHaveLength(1);
  });

  it("moves an id one place and stays put at the ends", () => {
    expect(moveId(["a", "b", "c"], "b", "up")).toEqual(["b", "a", "c"]);
    expect(moveId(["a", "b", "c"], "b", "down")).toEqual(["a", "c", "b"]);
    expect(moveId(["a", "b", "c"], "a", "up")).toEqual(["a", "b", "c"]);
    expect(moveId(["a", "b", "c"], "c", "down")).toEqual(["a", "b", "c"]);
    expect(moveId(["a"], "x", "up")).toEqual(["a"]);
  });

  it("keeps entries the owner cannot open when sending the new order", () => {
    const collection = { recipes: [{ id: "a" }, { id: "b" }], unavailableRecipeIds: ["gone"] };
    expect(orderAfterMove(collection as never, "b", "up")).toEqual(["b", "a", "gone"]);
  });
});
