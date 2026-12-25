import { describe, expect, it } from "bun:test";
import { freeTextSeconds, ingredientGroups, markdownHeading, stepGroups } from "./freeText";

describe("freeTextSeconds", () => {
  it("reads ISO durations, clock times, bare minutes and words", () => {
    expect(freeTextSeconds("PT1H30M")).toBe(5400);
    expect(freeTextSeconds("1:15")).toBe(4500);
    expect(freeTextSeconds("25")).toBe(1500);
    expect(freeTextSeconds("1 hr 20 min")).toBe(4800);
    expect(freeTextSeconds("20 Minuten")).toBe(1200);
    expect(freeTextSeconds("")).toBe(0);
    expect(freeTextSeconds("a while")).toBe(0);
    expect(freeTextSeconds(12)).toBe(0);
  });

  it("reads only the start of a text that is far too long for a time", () => {
    expect(freeTextSeconds(`20 min${" ".repeat(300)}1 h`)).toBe(1200);
    expect(freeTextSeconds("1h".repeat(1_000_000))).toBe(3600);
  });
});

describe("ingredientGroups and stepGroups", () => {
  it("parse free-text ingredients, start groups at headings and leave out empty ones", () => {
    const groups = ingredientGroups(["200 g flour", "## Filling", "2 apples", "", "## Empty"], markdownHeading);
    expect(groups.map((group) => [group.name, group.ingredients.map((ingredient) => [ingredient.amount, ingredient.unit, ingredient.name])])).toEqual([
      ["", [[200, "g", "flour"]]],
      ["Filling", [[2, "", "apples"]]],
    ]);
  });

  it("make steps of texts, with headings as groups", () => {
    const groups = stepGroups(["Mix.", "# Baking", "Bake."], markdownHeading);
    expect(groups.map((group) => [group.name, group.steps.map((step) => step.text)])).toEqual([["", ["Mix."]], ["Baking", ["Bake."]]]);
  });
});
