import { parseUnit, UNIT_IDS } from "@risu/shared/units";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { formatQuantity, unitLabel } from "./formatQuantity";

describe("formatQuantity", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("keeps the amount and unit as written in the original view", () => {
    expect(formatQuantity(2.5, "lb", "original")).toBe("2.5 lb");
    expect(formatQuantity(3, "", "original")).toBe("3");
  });

  it("converts to metric with rounded numbers", () => {
    expect(formatQuantity(1, "lb", "metric")).toBe("455 g");
    expect(formatQuantity(2, "cups", "metric")).toBe("475 ml");
  });

  it("converts to imperial with kitchen fractions", () => {
    expect(formatQuantity(250, "ml", "imperial")).toBe("1 cup");
    expect(formatQuantity(355, "ml", "imperial")).toBe("1 ½ cups");
  });

  it("picks the unit by size for adjusted amounts, and keeps what the author wrote otherwise", () => {
    expect(formatQuantity(1500, "g", "original", true)).toBe("1.5 kg");
    expect(formatQuantity(1500, "g", "original")).toBe("1500 g");
    expect(formatQuantity(1500, "g", "metric")).toBe("1500 g");
    expect(formatQuantity(6, "cups", "original", true)).toBe("1 ½ quarts");
  });

  it("never shows a tiny amount as nothing", () => {
    expect(formatQuantity(0.004, "g", "original")).toBe("0.004 g");
    expect(formatQuantity(0.0004, "", "original")).toBe("0.0004");
    expect(formatQuantity(0.004, "g", "original", true)).toBe("4 mg");
    expect(formatQuantity(0.375, "tsp", "original", true)).toBe("⅜ tsp");
    expect(formatQuantity(0, "g", "original")).toBe("0 g");
  });

  it("shows a gram of yeast in decimal ounces", () => {
    expect(formatQuantity(1, "g", "imperial")).toBe("0.04 oz");
  });

  it("does not convert counted units and leaves unknown ones as written", () => {
    expect(formatQuantity(5, "cloves", "metric")).toBe("5 cloves");
    expect(formatQuantity(2, "bundles", "imperial")).toBe("2 bundles");
  });

  it("names a known unit that is not converted in the app language", async () => {
    // A German recipe read in English
    expect(formatQuantity(2, "EL", "original")).toBe("2 tbsp");
    expect(formatQuantity(3, "Zehen", "metric")).toBe("3 cloves");
    expect(formatQuantity(1, "Prise", "imperial")).toBe("1 pinch");
    expect(formatQuantity(1, "Tablespoon", "original")).toBe("1 tbsp");
    await i18n.changeLanguage("de");
    // An English recipe read in German, spoons are never converted
    expect(formatQuantity(2, "tbsp", "metric")).toBe("2 EL");
    expect(formatQuantity(0.5, "tsp", "original")).toBe("0,5 TL");
    expect(formatQuantity(3, "cloves", "original")).toBe("3 Zehen");
    expect(formatQuantity(2, "pinches", "metric")).toBe("2 Prisen");
    expect(formatQuantity(2, "Stängel", "metric")).toBe("2 Stängel");
  });

  it("names units in the app language", async () => {
    await i18n.changeLanguage("de");
    expect(formatQuantity(1, "cup", "metric")).toBe("235 ml");
    expect(unitLabel("clove", 2)).toBe("Zehen");
  });

  // A unit name the app writes can end up in a recipe again, so it has to read back as the same unit
  it.each(["en", "de"])("writes unit names in %s that parseUnit reads back", async (language) => {
    await i18n.changeLanguage(language);
    for (const id of UNIT_IDS) {
      for (const count of [1, 2]) {
        expect(parseUnit(unitLabel(id, count)), `${id} x${count}: ${unitLabel(id, count)}`).toBe(id);
      }
    }
  });
});
