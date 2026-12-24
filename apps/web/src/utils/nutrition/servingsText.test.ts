import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { formatServings, suggestionText } from "./servingsText";

describe("formatServings", () => {
  it("writes halves with ½", () => {
    expect(formatServings(0.5)).toBe("½");
    expect(formatServings(1)).toBe("1");
    expect(formatServings(1.5)).toBe("1½");
    expect(formatServings(3)).toBe("3");
  });
});

describe("suggestionText", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("says servings, or the recipe's own word as written", async () => {
    const t = i18n.getFixedT(null, "recipe");
    expect(suggestionText(t, { kind: "servings", kcal: 0, percent: 0, servings: 0.5, unit: null })).toBe("Suggested: ½ serving");
    expect(suggestionText(t, { kind: "servings", kcal: 0, percent: 0, servings: 1, unit: null })).toBe("Suggested: 1 serving");
    expect(suggestionText(t, { kind: "servings", kcal: 0, percent: 0, servings: 1.5, unit: null })).toBe("Suggested: 1½ servings");
    expect(suggestionText(t, { kind: "servings", kcal: 0, percent: 0, servings: 2, unit: "Burritos" })).toBe("Suggested: 2 Burritos");
    await i18n.changeLanguage("de");
    const de = i18n.getFixedT(null, "recipe");
    expect(suggestionText(de, { kind: "servings", kcal: 0, percent: 0, servings: 1, unit: null })).toBe("Vorschlag: 1 Portion");
    expect(suggestionText(de, { kind: "servings", kcal: 0, percent: 0, servings: 20, unit: null })).toBe("Vorschlag: 20 Portionen");
    expect(suggestionText(de, { kind: "servings", kcal: 0, percent: 0, servings: 1.5, unit: "Baguettes" })).toBe("Vorschlag: 1½ Baguettes");
  });

  it("calls a recipe too light to suggest servings for a light dish, with the energy of one", async () => {
    const t = i18n.getFixedT(null, "recipe");
    expect(suggestionText(t, { kind: "light", unit: null, kcal: 15 })).toBe("A light dish: about 15 kcal a serving");
    expect(suggestionText(t, { kind: "light", unit: "Crackers", kcal: 1200 })).toBe("A light dish: about 1,200 kcal each");
    await i18n.changeLanguage("de");
    const de = i18n.getFixedT(null, "recipe");
    expect(suggestionText(de, { kind: "light", unit: null, kcal: 15 })).toBe("Ein leichtes Gericht: etwa 15 kcal pro Portion");
    expect(suggestionText(de, { kind: "light", unit: "Cracker", kcal: 8 })).toBe("Ein leichtes Gericht: etwa 8 kcal pro Stück");
  });
});
