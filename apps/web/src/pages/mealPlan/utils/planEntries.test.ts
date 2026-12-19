import type { MealPlanEntry, MealPlanSlot } from "@risu/shared/mealPlan";
import { maxSlots } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { entryAt, indexEntries, moveOutcome, plannedCount, plannedSlots, slotLabel, slotTint } from "./planEntries";

const slots: MealPlanSlot[] = [
  { id: "b", name: "Breakfast", key: "breakfast", position: 0 },
  { id: "l", name: "Lunch", key: "lunch", position: 1 },
  { id: "s", name: "Snack", key: null, position: 2 },
];

const entry = (id: string, date: string, slotId: string): MealPlanEntry => ({
  id,
  date,
  slotId,
  title: id,
  recipeId: null,
  available: true,
  recipe: null,
  servings: null,
  note: "",
  source: { type: "manual", ruleId: null, ruleName: null },
  addedBy: null,
});

const entries = [entry("e1", "2026-12-16", "b"), entry("e2", "2026-12-16", "s"), entry("e3", "2026-12-17", "l")];
const index = indexEntries(entries);

describe("entry index", () => {
  it("finds the entry at a place", () => {
    expect(entryAt(index, "2026-12-16", "s")?.id).toBe("e2");
    expect(entryAt(index, "2026-12-16", "l")).toBeUndefined();
  });

  it("counts and lists the planned slots of a day in slot order", () => {
    expect(plannedCount(index, "2026-12-16", slots)).toBe(2);
    expect(plannedSlots(index, "2026-12-16", slots).map((slot) => slot.id)).toEqual(["b", "s"]);
    expect(plannedCount(index, "2026-12-18", slots)).toBe(0);
  });
});

describe("moveOutcome", () => {
  const week = { from: "2026-12-14", to: "2026-12-20" };

  it("is a move into a free slot, a swap onto an entry and nothing for the same place", () => {
    expect(moveOutcome(index, week, entries[0], "2026-12-18", "b")).toBe("move");
    expect(moveOutcome(index, week, entries[0], "2026-12-17", "l")).toBe("swap");
    expect(moveOutcome(index, week, entries[0], "2026-12-16", "b")).toBe("same");
  });

  it("cannot tell what a day outside the loaded range holds", () => {
    expect(moveOutcome(index, week, entries[0], "2026-12-22", "b")).toBe("unknown");
    expect(moveOutcome(index, week, entries[0], "2026-12-13", "l")).toBe("unknown");
  });
});

describe("slotLabel", () => {
  it("translates default slots and keeps custom names", () => {
    expect(slotLabel({ name: "Frühstück", key: "breakfast" })).toBe("Breakfast");
    expect(slotLabel({ name: "Snack", key: null })).toBe("Snack");
  });
});

describe("slotTint", () => {
  it("follows the slot order", () => {
    expect(slotTint(slots, "l")).toBe("lunch");
    expect(slotTint(slots, "missing")).toBe("breakfast");
  });

  it("gives every slot up to the maximum its own tint", () => {
    const many = Array.from({ length: maxSlots }, (_, index) => ({ ...slots[0], id: `s${index}` }));
    const tints = many.map((slot) => slotTint(many, slot.id));
    expect(new Set(tints).size).toBe(maxSlots);
  });
});
