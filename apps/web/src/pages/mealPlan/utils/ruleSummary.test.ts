import type { MealPlanRule, MealPlanSlot } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { makeCategory } from "@/test/recipeFixtures";
import { filterChips, ruleProblem, slotsText, weekdaysText } from "./ruleSummary";

const rule = (patch: Partial<MealPlanRule> = {}): MealPlanRule => ({
  id: "r1",
  createdBy: "u1",
  createdByName: "Anna",
  matchCount: 3,
  broken: false,
  name: "Dinners",
  slotIds: ["d"],
  weekdays: [1, 2, 3, 4],
  categoryIds: [],
  labelId: null,
  labelScope: "household",
  maxTotalMinutes: null,
  maxDifficulty: null,
  noRepeatDays: null,
  notCookedDays: null,
  diet: null,
  avoids: [],
  ignoreDietaryNeeds: false,
  includeDiscover: false,
  ...patch,
});

const labels = [{ id: "l1", text: "Want to try", color: "sky", icon: "flag", position: 0 } as const];
const context = { categories: [makeCategory({ id: "c1", name: "Pasta" }), makeCategory({ id: "c2", name: "Soup" })], labels: [...labels], householdName: "Home" };

describe("weekdaysText", () => {
  it("names a run of days by its ends and other days one by one", () => {
    expect(weekdaysText([1, 2, 3, 4])).toBe("Mon–Thu");
    expect(weekdaysText([6, 7])).toBe("Sat, Sun");
    expect(weekdaysText([1, 3, 5])).toBe("Mon, Wed, Fri");
    expect(weekdaysText([1])).toBe("Mon");
    expect(weekdaysText([4, 2, 3])).toBe("Tue–Thu");
  });

  it("says every day for all seven", () => {
    expect(weekdaysText([1, 2, 3, 4, 5, 6, 7])).toBe("Every day");
  });
});

describe("slotsText", () => {
  const slots: MealPlanSlot[] = [
    { id: "b", name: "Breakfast", key: "breakfast", position: 0 },
    { id: "d", name: "Dinner", key: "dinner", position: 1 },
  ];

  it("lists the rule's slots in slot order", () => {
    expect(slotsText(["d", "b"], slots)).toBe("Breakfast, Dinner");
    expect(slotsText(["gone"], slots)).toBe("");
  });
});

describe("ruleProblem", () => {
  it("is none for a healthy rule", () => {
    expect(ruleProblem(rule(), context.labels)).toBeNull();
  });

  it("tells a deleted label from a deleted category", () => {
    expect(ruleProblem(rule({ broken: true, labelId: "gone" }), context.labels)).toBe("label");
    expect(ruleProblem(rule({ broken: true, labelId: "l1", categoryIds: ["gone"] }), context.labels)).toBe("category");
  });
});

describe("filterChips", () => {
  it("has no chips for a rule without filters", () => {
    expect(filterChips(rule(), context)).toEqual([]);
  });

  it("describes every filter", () => {
    const chips = filterChips(rule({ categoryIds: ["c1", "c2"], labelId: "l1", maxTotalMinutes: 30, maxDifficulty: 2, noRepeatDays: 14, notCookedDays: 30 }), context).map((chip) => chip.text);
    expect(chips).toEqual(["categories Pasta, Soup", "label Want to try", "anyone in Home", "max 30 min", "max Easy", "no repeats 14 days", "not cooked in 30 days"]);
  });

  it("names the rule's own diet and contents, and that it ignores everyone's", () => {
    const chips = filterChips(rule({ diet: "vegan", avoids: ["gluten", "nuts"], ignoreDietaryNeeds: true }), context).map((chip) => chip.text);
    expect(chips).toEqual(["Vegan", "no gluten, nuts", "ignores dietary needs"]);
  });

  it("names whose labels count", () => {
    expect(filterChips(rule({ labelId: "l1", labelScope: "mine" }), context).map((chip) => chip.text)).toContain("only mine");
    expect(filterChips(rule({ labelId: "l1", labelScope: "mine" }), { ...context, viewerId: "u1" }).map((chip) => chip.text)).toContain("only mine");
  });

  it("names the creator on another member's \"only mine\" rule", () => {
    expect(filterChips(rule({ labelId: "l1", labelScope: "mine" }), { ...context, viewerId: "u2" }).map((chip) => chip.text)).toContain("only Anna's");
    expect(filterChips(rule({ labelId: "l1", labelScope: "mine", createdBy: null, createdByName: null }), { ...context, viewerId: "u2" }).map((chip) => chip.text)).toContain("only a former member's");
  });

  it("skips categories that no longer exist", () => {
    expect(filterChips(rule({ categoryIds: ["gone"] }), context)).toEqual([]);
  });
});
