import { describe, expect, it } from "vitest";
import { gramsOf, isSmallMeasure } from "./grams";

const flour = { density: 0.53, units: {} };
const garlic = { density: null, units: { clove: 5, piece: 50 } };
const onion = { density: null, units: { piece: 110 }, names: { en: { name: "Onion", plural: "Onions", spellings: [] }, de: { name: "Zwiebel", plural: "Zwiebeln", spellings: [] } } };
const paprika = { density: 0.5, units: {} };
const wine = { density: 0.99, units: {} };
const salt = { density: 1.2, units: { pinch: 0.5 } };
const unknown = { density: null, units: {} };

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
    [1, "heaped tbsp", flour, 11.8],
    [1, "gehäufter EL", flour, 11.8],
    [1, "Pinch", paprika, 0.4],
    [2, "Prisen", unknown, 0.8],
    [1, "pinch", salt, 0.5],
    [1, "Msp.", paprika, 0.4],
    [1, "dash", wine, 0.6],
    [1, "splash", wine, 9.9],
    [1, "generous splash", wine, 19.8],
    [1, "Schuss", unknown, 10],
    [1, "tsp", paprika, 2.5],
    [1, "Onion", onion, 110],
    [2, "Zwiebeln", onion, 220],
    [1, "kleine", onion, 82.5],
    [1, "Bean", { density: null, units: { piece: 3 } }, 3],
    [1, "Shallot", onion, null],
    [1, "Onion", garlic, null],
  ])("%d %s is %s g", (amount, unit, food, expected) => {
    expect(gramsOf(amount, unit, food)).toBe(expected);
  });
});

describe("small measures", () => {
  it.each(["pinch", "Prise", "dash", "Schuss", "generous splash", "Msp.", "tsp", "heaped tbsp", "EL", "sprig", "to taste", "Some", "a bit", "few", "As needed", "etwas", "n. B.", "nach Belieben", "Blätter"])("%j is small", (unit) => {
    expect(isSmallMeasure(unit)).toBe(true);
  });

  it.each(["", "g", "cup", "piece", "can", "pack", "bunch", "Onion", "Bean"])("%j is not", (unit) => {
    expect(isSmallMeasure(unit)).toBe(false);
  });
});
