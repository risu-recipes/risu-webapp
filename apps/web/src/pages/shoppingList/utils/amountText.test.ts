import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../../../i18n/i18n";
import { amountText, groupServingsText } from "./amountText";

describe("amountText", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("converts recipe amounts to the unit system", () => {
    expect(amountText({ amount: 1, unit: "lb", manual: false }, "metric")).toBe("455 g");
    expect(amountText({ amount: 1, unit: "lb", manual: false }, "original")).toBe("1 lb");
  });

  it("says to taste for a recipe item without an amount, and nothing for a manual one", () => {
    expect(amountText({ amount: null, unit: "", manual: false }, "metric")).toBe("to taste");
    expect(amountText({ amount: null, unit: "", manual: true }, "metric")).toBe("");
  });

  it("leaves manual items as typed", () => {
    expect(amountText({ amount: 2, unit: "lb", manual: true }, "metric")).toBe("2 lb");
    expect(amountText({ amount: 2000, unit: "g", manual: true, adjusted: true }, "original")).toBe("2000 g");
  });

  it("names the unit of a converted line and picks the unit of a scaled one by size", () => {
    expect(amountText({ amount: 1.5, unit: "lb", manual: false, converted: true }, "imperial")).toBe("1 ½ lb");
    expect(amountText({ amount: 1500, unit: "g", manual: false, adjusted: true }, "original")).toBe("1.5 kg");
    expect(amountText({ amount: 1500, unit: "g", manual: false }, "original")).toBe("1500 g");
  });

  it("uses the app language", async () => {
    await i18n.changeLanguage("de");
    expect(amountText({ amount: 1.5, unit: "", manual: false }, "original")).toBe("1,5");
  });
});

describe("groupServingsText", () => {
  it("says the servings, in the recipe's own word, or a factor when it does not say what it makes", () => {
    expect(groupServingsText({ amountsTo: { amount: 4, unit: "servings" }, amountMultiplier: 1.5 })).toBe("6 servings");
    expect(groupServingsText({ amountsTo: { amount: 2, unit: "" }, amountMultiplier: 1 })).toBe("2");
    expect(groupServingsText({ amountsTo: { amount: 0, unit: "" }, amountMultiplier: 1.5 })).toBe("×1.5");
  });
});
