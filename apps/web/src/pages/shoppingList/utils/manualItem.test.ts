import { describe, expect, it } from "vitest";
import { parseManualItem } from "./manualItem";

describe("parseManualItem", () => {
  it("takes plain text as the name", () => {
    expect(parseManualItem("  Toilet paper ")).toEqual({ name: "Toilet paper", amount: null, unit: "" });
  });

  it("is null for empty text", () => {
    expect(parseManualItem("   ")).toBeNull();
  });

  it("reads a leading number as the amount", () => {
    expect(parseManualItem("2 eggs")).toEqual({ name: "eggs", amount: 2, unit: "" });
    expect(parseManualItem("1,5 red onions")).toEqual({ name: "red onions", amount: 1.5, unit: "" });
  });

  it("reads a known unit after the amount", () => {
    expect(parseManualItem("2 l milk")).toEqual({ name: "milk", amount: 2, unit: "l" });
    expect(parseManualItem("500 g Spaghetti")).toEqual({ name: "Spaghetti", amount: 500, unit: "g" });
  });

  it("reads a known unit glued to the amount", () => {
    expect(parseManualItem("500g Mehl")).toEqual({ name: "Mehl", amount: 500, unit: "g" });
    expect(parseManualItem("1,5l Milch")).toEqual({ name: "Milch", amount: 1.5, unit: "l" });
    expect(parseManualItem("2EL Zucker")).toEqual({ name: "Zucker", amount: 2, unit: "EL" });
  });

  it("keeps an unknown word glued to a number as typed", () => {
    expect(parseManualItem("3er Pack")).toEqual({ name: "3er Pack", amount: null, unit: "" });
    expect(parseManualItem("2x Butter")).toEqual({ name: "2x Butter", amount: null, unit: "" });
    expect(parseManualItem("500g")).toEqual({ name: "500g", amount: null, unit: "" });
    expect(parseManualItem("0g Zucker")).toEqual({ name: "0g Zucker", amount: null, unit: "" });
  });

  it("keeps a unit without a name as the name", () => {
    expect(parseManualItem("2 g")).toEqual({ name: "g", amount: 2, unit: "" });
  });

  it("keeps text that only starts with digits as the name", () => {
    expect(parseManualItem("7up")).toEqual({ name: "7up", amount: null, unit: "" });
    expect(parseManualItem("0 apples")).toEqual({ name: "0 apples", amount: null, unit: "" });
  });
});
