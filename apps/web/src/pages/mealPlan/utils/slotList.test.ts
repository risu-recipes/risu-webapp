import type { MealPlanSlot } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { addSlot, canAddSlot, canRemoveSlot, isSlotNameValid, moveSlot, removeSlot, renameSlot } from "./slotList";

const slot = (id: string, name: string, key: MealPlanSlot["key"] = null): MealPlanSlot => ({ id, name, key, position: 0 });
const slots = [slot("b", "Breakfast", "breakfast"), slot("l", "Lunch", "lunch"), slot("d", "Dinner", "dinner")];

describe("slot list changes", () => {
  it("adds a trimmed new slot without an id at the end", () => {
    expect(addSlot(slots, " Snack ")).toEqual([
      { id: "b", name: "Breakfast" },
      { id: "l", name: "Lunch" },
      { id: "d", name: "Dinner" },
      { name: "Snack" },
    ]);
  });

  it("renames one slot and keeps the stored names of the others", () => {
    expect(renameSlot(slots, "l", " Brunch ")).toEqual([
      { id: "b", name: "Breakfast" },
      { id: "l", name: "Brunch" },
      { id: "d", name: "Dinner" },
    ]);
  });

  it("removes a slot", () => {
    expect(removeSlot(slots, "l").map((entry) => entry.id)).toEqual(["b", "d"]);
  });

  it("moves a slot up or down and leaves the ends alone", () => {
    expect(moveSlot(slots, "d", "up").map((entry) => entry.id)).toEqual(["b", "d", "l"]);
    expect(moveSlot(slots, "b", "down").map((entry) => entry.id)).toEqual(["l", "b", "d"]);
    expect(moveSlot(slots, "b", "up").map((entry) => entry.id)).toEqual(["b", "l", "d"]);
  });

  it("keeps at least one slot and at most eight", () => {
    expect(canRemoveSlot(slots)).toBe(true);
    expect(canRemoveSlot([slots[0]])).toBe(false);
    expect(canAddSlot(slots)).toBe(true);
    expect(canAddSlot(Array.from({ length: 8 }, (_, index) => slot(String(index), "x")))).toBe(false);
  });

  it("takes names of 1 to 30 characters", () => {
    expect(isSlotNameValid("Snack")).toBe(true);
    expect(isSlotNameValid("  ")).toBe(false);
    expect(isSlotNameValid("x".repeat(31))).toBe(false);
  });
});
