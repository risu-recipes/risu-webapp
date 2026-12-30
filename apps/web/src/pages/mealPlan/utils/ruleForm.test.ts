import type { MealPlanRule } from "@risu/shared/mealPlan";
import { describe, expect, it } from "vitest";
import { difficultyCapId, difficultyCapValue, emptyRuleForm, hasErrors, previewFilters, ruleToForm, toRuleInput, validateRuleForm } from "./ruleForm";

const rule: MealPlanRule = {
  id: "r1",
  createdBy: "u1",
  createdByName: "Anna",
  matchCount: 5,
  broken: false,
  name: "Weeknight dinners",
  slotIds: ["dinner"],
  weekdays: [1, 2, 3, 4],
  categoryIds: ["c1"],
  labelId: null,
  labelScope: "household",
  maxTotalMinutes: 30,
  maxDifficulty: 2,
  noRepeatDays: 14,
  notCookedDays: null,
  diet: null,
  avoids: [],
  ignoreDietaryNeeds: false,
  includeDiscover: false,
};

const known = { categoryIds: ["c1", "c2"], labelIds: ["l1"] };

describe("rule form", () => {
  it("starts a new rule on every day in the first slot", () => {
    expect(emptyRuleForm("b")).toMatchObject({ slotIds: ["b"], weekdays: [1, 2, 3, 4, 5, 6, 7], categoryIds: [], maxTotalMinutes: null });
    expect(emptyRuleForm(undefined).slotIds).toEqual([]);
  });

  it("takes the editable fields of a rule", () => {
    const form = ruleToForm(rule, known);
    expect(form).not.toHaveProperty("id");
    expect(form).not.toHaveProperty("matchCount");
    expect(form.maxTotalMinutes).toBe(30);
  });

  it("drops the categories and label of a broken rule that are gone", () => {
    const broken = { ...rule, broken: true, categoryIds: ["c1", "gone"], labelId: "deleted" };
    expect(ruleToForm(broken, known)).toMatchObject({ categoryIds: ["c1"], labelId: null });
    expect(ruleToForm({ ...broken, labelId: "l1" }, known).labelId).toBe("l1");
  });

  it("keeps the ids of a healthy rule whatever the lists hold", () => {
    expect(ruleToForm({ ...rule, labelId: "l9" }, { categoryIds: [], labelIds: [] })).toMatchObject({ categoryIds: ["c1"], labelId: "l9" });
  });

  it("asks for a name, a slot and a weekday", () => {
    expect(validateRuleForm({ ...ruleToForm(rule, known), name: "  " }).name).toBe("required");
    expect(validateRuleForm({ ...ruleToForm(rule, known), name: "x".repeat(61) }).name).toBe("tooLong");
    expect(validateRuleForm({ ...ruleToForm(rule, known), slotIds: [] }).slots).toBe(true);
    expect(validateRuleForm({ ...ruleToForm(rule, known), weekdays: [] }).weekdays).toBe(true);
    expect(hasErrors(validateRuleForm(ruleToForm(rule, known)))).toBe(false);
    expect(hasErrors(validateRuleForm(emptyRuleForm("b")))).toBe(true);
  });

  it("trims the name and resets the label scope when there is no label", () => {
    expect(toRuleInput({ ...ruleToForm(rule, known), name: " Dinners ", labelScope: "mine" })).toMatchObject({ name: "Dinners", labelScope: "household" });
    expect(toRuleInput({ ...ruleToForm(rule, known), labelId: "l1", labelScope: "mine" }).labelScope).toBe("mine");
  });

  it("fills in what an unfinished form lacks for the preview", () => {
    const filters = previewFilters({ ...emptyRuleForm("b"), slotIds: [], weekdays: [] }, "b");
    expect(filters.slotIds).toEqual(["b"]);
    expect(filters.weekdays).toHaveLength(7);
    expect(previewFilters(ruleToForm(rule, known), "b").slotIds).toEqual(["dinner"]);
  });

  it("leaves the name out of the preview, so an unnamed rule still counts", () => {
    expect(previewFilters(emptyRuleForm("b"), "b")).not.toHaveProperty("name");
    expect(previewFilters(emptyRuleForm("b"), "b")).not.toHaveProperty("ruleId");
    expect(previewFilters(emptyRuleForm("b"), "b", "r1")).toHaveProperty("ruleId", "r1");
  });

  it("maps the difficulty cap to the select and back", () => {
    expect(difficultyCapId(null)).toBe("any");
    expect(difficultyCapId(2)).toBe("easy");
    expect(difficultyCapId(1)).toBe("easy");
    expect(difficultyCapId(3)).toBe("medium");
    expect(difficultyCapId(5)).toBe("any");
    expect(difficultyCapValue("medium")).toBe(3);
    expect(difficultyCapValue("any")).toBeNull();
  });
});
