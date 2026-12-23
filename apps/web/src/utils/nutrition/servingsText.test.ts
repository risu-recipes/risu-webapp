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
    expect(suggestionText(t, { servings: 0.5, unit: null })).toBe("For you: ½ serving");
    expect(suggestionText(t, { servings: 1, unit: null })).toBe("For you: 1 serving");
    expect(suggestionText(t, { servings: 1.5, unit: null })).toBe("For you: 1½ servings");
    expect(suggestionText(t, { servings: 2, unit: "Burritos" })).toBe("For you: 2 Burritos");
    await i18n.changeLanguage("de");
    const de = i18n.getFixedT(null, "recipe");
    expect(suggestionText(de, { servings: 1, unit: null })).toBe("Für dich: 1 Portion");
    expect(suggestionText(de, { servings: 21, unit: null })).toBe("Für dich: 21 Portionen");
    expect(suggestionText(de, { servings: 1.5, unit: "Baguettes" })).toBe("Für dich: 1½ Baguettes");
  });
});
