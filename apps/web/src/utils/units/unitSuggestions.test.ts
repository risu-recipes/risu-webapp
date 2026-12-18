import { describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { unitSuggestions } from "./unitSuggestions";

describe("unitSuggestions", () => {
  it("offers every known unit in the app language", async () => {
    expect(unitSuggestions()).toEqual(expect.arrayContaining(["g", "tbsp", "clove"]));
    await i18n.changeLanguage("de");
    expect(unitSuggestions()).toEqual(expect.arrayContaining(["g", "EL", "Zehe"]));
    await i18n.changeLanguage("en");
  });
});
