import { parseUnit, UNIT_IDS } from "@risu/shared/units";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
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

  it("shows a gram of yeast in decimal ounces", () => {
    expect(formatQuantity(1, "g", "imperial")).toBe("0.04 oz");
  });

  it("leaves counted and unknown units alone", () => {
    expect(formatQuantity(5, "cloves", "metric")).toBe("5 cloves");
    expect(formatQuantity(2, "bundles", "imperial")).toBe("2 bundles");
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
