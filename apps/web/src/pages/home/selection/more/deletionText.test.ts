import { describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { makeOverview } from "@/test/recipeFixtures";
import { partsOf } from "../selectionParts";
import { deletionText } from "./deletionText";

const mia = { id: "u2", username: "mia", displayName: "Mia" };
const own = [makeOverview({ id: "r1", title: "Soup" }), makeOverview({ id: "r2", title: "Stew" })];
const saved = [makeOverview({ id: "r3", title: "Shakshuka", owner: mia, saved: true }), makeOverview({ id: "r4", title: "Ramen", owner: mia, saved: true })];
const household = [makeOverview({ id: "r5", title: "Curry", owner: mia, visibility: "household" })];

const text = (recipes: typeof own) => deletionText(i18n.getFixedT("en", "selection"), partsOf(recipes, "u1"));

describe("what deleting the selected recipes does", () => {
  it("names a single recipe and counts several", () => {
    expect(text([own[0]!])).toBe("Your recipe “Soup” and its photos are deleted for good.");
    expect(text([...own, saved[0]!])).toBe("Your 2 own recipes and their photos are deleted for good. “Shakshuka” is by Mia and only leaves your saved recipes.");
    expect(text([...own, ...saved])).toContain("2 recipes by others only leave your saved recipes.");
  });

  it("says that the household's recipes stay", () => {
    expect(text([own[0]!, ...household])).toContain("“Curry” is by Mia from your household and stays.");
  });
});
