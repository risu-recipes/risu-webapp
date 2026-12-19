import { describe, expect, it } from "vitest";
import { manualItemChange, manualItemText } from "./manualItemText";

describe("manualItemText", () => {
  it("writes an item the way it is typed to add it", () => {
    expect(manualItemText({ name: "Milk", amount: 2, unit: "l" })).toBe("2 l Milk");
    expect(manualItemText({ name: "eggs", amount: 6, unit: "" })).toBe("6 eggs");
    expect(manualItemText({ name: "Bread", amount: null, unit: "" })).toBe("Bread");
  });
});

describe("manualItemChange", () => {
  const milk = { name: "Milk", amount: 2, unit: "l" };

  it("parses the edited text", () => {
    expect(manualItemChange(milk, "3 l oat milk")).toEqual({ name: "oat milk", amount: 3, unit: "l" });
    expect(manualItemChange(milk, "Milk")).toEqual({ name: "Milk", amount: null, unit: "" });
  });

  it("is null for the same or an empty text", () => {
    expect(manualItemChange(milk, " 2 l Milk ")).toBeNull();
    expect(manualItemChange(milk, "  ")).toBeNull();
  });
});
