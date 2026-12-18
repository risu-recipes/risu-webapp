import { describe, expect, it } from "vitest";
import { decimalSeparator, withDecimalSeparator } from "./numberUtils";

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
