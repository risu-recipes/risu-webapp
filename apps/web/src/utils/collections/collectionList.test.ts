import type { CollectionListItem } from "@risu/shared/collection";
import { describe, expect, it } from "vitest";
import { countHousehold, countSaved, filterCollections, isStub, orderAfterMove, orderAfterMoveTo } from "./collectionList";

const owner = { id: "me", username: "me", displayName: "Me" };
const leo = { id: "leo", username: "leo", displayName: "Leo" };
const base = { description: "", visibility: "public", recipeCount: 1, hasCover: false, imageVersion: 0, coverRecipe: null, createdAt: "", updatedAt: "", saved: false } as const;

const items: CollectionListItem[] = [
  { ...base, id: "a", name: "Weeknight dinners", owner },
  { ...base, id: "b", name: "Summer salads", owner: leo, saved: true },
  { id: "c", name: "Old soups", owner: leo, available: false, savedAt: "" },
  { ...base, id: "d", name: "Christmas", owner: leo, visibility: "household" },
];

describe("collection list", () => {
  it("tells stubs apart", () => {
    expect(items.map(isStub)).toEqual([false, false, true, false]);
  });

  it("filters by source and by name", () => {
    expect(filterCollections(items, "all", "me", "").map((item) => item.id)).toEqual(["a", "b", "c", "d"]);
    expect(filterCollections(items, "mine", "me", "").map((item) => item.id)).toEqual(["a"]);
    expect(filterCollections(items, "saved", "me", "").map((item) => item.id)).toEqual(["b", "c"]);
    expect(filterCollections(items, "all", "me", " SALAD ").map((item) => item.id)).toEqual(["b"]);
    expect(countSaved(items, "me")).toBe(2);
  });

  it("keeps the household's collections apart from the saved ones", () => {
    expect(filterCollections(items, "household", "me", "").map((item) => item.id)).toEqual(["d"]);
    expect(countHousehold(items, "me")).toBe(1);
    // A household collection of the viewer is theirs
    expect(countHousehold(items, "leo")).toBe(0);
    expect(filterCollections(items, "mine", "leo", "").map((item) => item.id)).toEqual(["b", "d"]);
  });

  it("keeps entries the owner cannot open when sending the new order", () => {
    const collection = { recipes: [{ id: "a" }, { id: "b" }], unavailableRecipeIds: ["gone"] };
    expect(orderAfterMove(collection as never, "b", "up")).toEqual(["b", "a", "gone"]);
    expect(orderAfterMoveTo(collection as never, "a", 1)).toEqual(["b", "a", "gone"]);
  });
});
