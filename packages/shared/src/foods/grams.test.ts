import { describe, expect, it } from "vitest";
import { gramsOf } from "./grams";

const flour = { density: 0.53, units: {} };
const garlic = { density: null, units: { clove: 5, piece: 50 } };
const onion = { density: null, units: { piece: 110 } };

describe("grams of an amount", () => {
  it.each([
    [200, "g", flour, 200],
    [1.5, "kg", flour, 1500],
    [2, "oz", flour, 56.7],
    [1, "cup", flour, 125.4],
    [2, "EL", flour, 15.7],
    [100, "ml", garlic, null],
    [3, "cloves", garlic, 15],
    [3, "Zehen", garlic, 15],
    [1, "piece", garlic, 50],
    [2, "", onion, 220],
    [2, "Stück", onion, 220],
    [1, "bunch", onion, null],
    [0, "g", flour, null],
    [2, "handful of love", flour, null],
  ])("%d %s is %s g", (amount, unit, food, expected) => {
    expect(gramsOf(amount, unit, food)).toBe(expected);
  });
});
