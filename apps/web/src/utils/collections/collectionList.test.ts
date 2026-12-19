import type { CollectionListItem } from "@risu/shared/collection";
import { describe, expect, it } from "vitest";
import { countSaved, filterCollections, isStub, orderAfterMove, orderAfterMoveTo } from "./collectionList";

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

  it("keeps entries the owner cannot open when sending the new order", () => {
    const collection = { recipes: [{ id: "a" }, { id: "b" }], unavailableRecipeIds: ["gone"] };
    expect(orderAfterMove(collection as never, "b", "up")).toEqual(["b", "a", "gone"]);
    expect(orderAfterMoveTo(collection as never, "a", 1)).toEqual(["b", "a", "gone"]);
  });
});
