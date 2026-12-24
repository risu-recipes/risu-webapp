import type { Deletion } from "./deletionText";
import { describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { deletionText } from "./deletionText";

const t = i18n.getFixedT("en", "selection");
const by = (ownerName: string, ...titles: string[]) => titles.map((title) => ({ title, ownerName }));
const none: Deletion = { own: [], saved: [], household: [] };
const ofRecipes = (deletion: Partial<Deletion>) => deletionText({ ...none, ...deletion }, (group, about) => t(`delete.${group}`, about));
const ofCollections = (deletion: Partial<Deletion>) => deletionText({ ...none, ...deletion }, (group, about) => t(`ofCollections.delete.${group}`, about));

describe("what deleting the selected items does", () => {
  it("names a single recipe and counts several", () => {
    expect(ofRecipes({ own: by("Jan", "Soup") })).toBe("Your recipe “Soup” and its photos are deleted for good.");
    expect(ofRecipes({ own: by("Jan", "Soup", "Stew"), saved: by("Mia", "Shakshuka") })).toBe("Your 2 own recipes and their photos are deleted for good. “Shakshuka” is by Mia and only leaves your saved recipes.");
    expect(ofRecipes({ own: by("Jan", "Soup"), saved: by("Mia", "Shakshuka", "Ramen") })).toContain("2 recipes by others only leave your saved recipes.");
  });

  it("says that the household's recipes stay", () => {
    expect(ofRecipes({ own: by("Jan", "Soup"), household: by("Mia", "Curry") })).toContain("“Curry” is by Mia from your household and stays.");
  });

  it("says that the recipes of deleted collections stay", () => {
    expect(ofCollections({ own: by("Jan", "Weekdays"), saved: by("Mia", "Ramen", "Udon"), household: by("Ben", "Grill") })).toBe(
      "Your collection “Weekdays” is deleted for good. The recipes in it stay. 2 collections by others only leave your saved collections. “Grill” is by Ben from your household and stays."
    );
  });
});
