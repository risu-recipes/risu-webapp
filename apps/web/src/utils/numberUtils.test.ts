import { describe, expect, it } from "vitest";
import { i18n } from "../i18n/i18n";
import { decimalSeparator, formatFactor, formatPercent, formatWhole, withDecimalSeparator } from "./numberUtils";

describe("formatWhole, formatFactor and formatPercent", () => {
  it("group digits, keep a factor's digits and write percentages as the language does", async () => {
    expect(formatWhole(2390)).toBe("2,390");
    expect(formatWhole(780.4)).toBe("780");
    expect(formatFactor(1.375)).toBe("1.375");
    expect(formatFactor(1.2)).toBe("1.2");
    expect(formatPercent(22)).toBe("22%");
    expect(formatPercent(0)).toBe("0%");
    expect(formatPercent(0.2)).toBe("<1%");
    await i18n.changeLanguage("de");
    try {
      expect(formatWhole(2390)).toBe("2.390");
      expect(formatFactor(1.375)).toBe("1,375");
      expect(formatPercent(22)).toBe("22\u00A0%");
      expect(formatPercent(0.2)).toBe("<1\u00A0%");
    } finally {
      await i18n.changeLanguage("en");
    }
  });
});

describe("decimalSeparator", () => {
  it("is a comma in German and a point in English", () => {
    expect(decimalSeparator("de-DE")).toBe(",");
    expect(decimalSeparator("en-GB")).toBe(".");
  });
});

describe("withDecimalSeparator", () => {
  it("turns the other separator into the locale's", () => {
    expect(withDecimalSeparator(".", ",")).toBe(",");
    expect(withDecimalSeparator("1.5", ",")).toBe("1,5");
    expect(withDecimalSeparator(",", ".")).toBe(".");
    expect(withDecimalSeparator("0,25", ".")).toBe("0.25");
  });

  it("leaves text without the other separator alone", () => {
    expect(withDecimalSeparator("15", ",")).toBeUndefined();
    expect(withDecimalSeparator(",", ",")).toBeUndefined();
    expect(withDecimalSeparator(null, ",")).toBeUndefined();
  });

  it("leaves text that has both separators alone", () => {
    expect(withDecimalSeparator("1.500,5", ",")).toBeUndefined();
  });
});
