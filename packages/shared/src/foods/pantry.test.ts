import { describe, expect, it } from "vitest";
import { coveredBy, haveStatusOf, isCountedLine, parseHaveFoods, sameFamily, stapleCovers } from "./pantry";

const parents: Record<string, string> = {
  "red-onion": "onion",
  "white-onion": "onion",
  "baby-spinach": "spinach",
  "extra-virgin-olive-oil": "olive-oil",
  "palm-sugar": "sugar",
  "muscovado": "sugar",
  "truffle-oil": "olive-oil",
  "bread-flour": "flour",
  "smoked-salt": "salt",
  "dark-brown-sugar": "brown-sugar",
  "brown-sugar": "sugar",
};
const parentOf = (id: string) => parents[id] ?? null;

describe("food families", () => {
  it("matches the same food and a food with its kinds, both ways", () => {
    expect(sameFamily("onion", "onion", parentOf)).toBe(true);
    expect(sameFamily("onion", "red-onion", parentOf)).toBe(true);
    expect(sameFamily("red-onion", "onion", parentOf)).toBe(true);
  });

  it("does not match two kinds of one food, or other foods", () => {
    expect(sameFamily("red-onion", "white-onion", parentOf)).toBe(false);
    expect(sameFamily("onion", "spinach", parentOf)).toBe(false);
  });

  it("finds a food among several", () => {
    expect(coveredBy("baby-spinach", ["egg", "spinach"], parentOf)).toBe(true);
    expect(coveredBy("feta", ["egg", "spinach"], parentOf)).toBe(false);
  });

  it("reaches over three levels: a grandchild and its grandparent are one family, two cousins are not", () => {
    expect(sameFamily("dark-brown-sugar", "sugar", parentOf)).toBe(true);
    expect(sameFamily("sugar", "dark-brown-sugar", parentOf)).toBe(true);
    expect(sameFamily("dark-brown-sugar", "palm-sugar", parentOf)).toBe(false);
    expect(coveredBy("dark-brown-sugar", ["sugar"], parentOf)).toBe(true);
    expect(stapleCovers("sugar", ["dark-brown-sugar"], parentOf)).toBe(true);
    expect(stapleCovers("brown-sugar", ["dark-brown-sugar"], parentOf)).toBe(true);
    expect(stapleCovers("dark-brown-sugar", ["sugar"], parentOf)).toBe(false);
  });

  it("survives a broken family that points back at itself", () => {
    const loop = (id: string) => (id === "a" ? "b" : id === "b" ? "a" : null);
    expect(sameFamily("a", "c", loop)).toBe(false);
    expect(sameFamily("a", "b", loop)).toBe(true);
  });
});

describe("staples", () => {
  it("stand for the same food, and a staple that is a kind of the needed food stands for it", () => {
    expect(stapleCovers("sugar", ["sugar"], parentOf)).toBe(true);
    expect(stapleCovers("salt", ["smoked-salt"], parentOf)).toBe(true);
    expect(stapleCovers("water", [], parentOf)).toBe(true);
  });

  it("never stand for a more specific kind: sugar is not palm sugar, olive oil not truffle oil, flour not bread flour", () => {
    expect(stapleCovers("palm-sugar", ["sugar"], parentOf)).toBe(false);
    expect(stapleCovers("muscovado", ["sugar"], parentOf)).toBe(false);
    expect(stapleCovers("truffle-oil", ["olive-oil"], parentOf)).toBe(false);
    expect(stapleCovers("bread-flour", ["flour"], parentOf)).toBe(false);
  });
});

describe("counted lines", () => {
  it("counts lines with an amount that is not a small measure", () => {
    expect(isCountedLine({ amount: 500, unit: "g" })).toBe(true);
    expect(isCountedLine({ amount: 2, unit: "" })).toBe(true);
    expect(isCountedLine({ amount: 0.5, unit: "bunch" })).toBe(true);
  });

  it("leaves out a teaspoon or less, vague amounts and lines without an amount", () => {
    for (const unit of ["tsp", "TL", "pinch", "Prise", "dash", "Schuss", "Msp", "drops", "Tropfen", "to taste", "nach Geschmack", "some"]) {
      expect(isCountedLine({ amount: 1, unit }), unit).toBe(false);
    }
    expect(isCountedLine({ amount: 0, unit: "" })).toBe(false);
  });

  it("counts tablespoons, sprigs and leaves, since cream and fresh herbs are what gets used up", () => {
    for (const unit of ["tbsp", "EL", "sprig", "Zweige", "leaves", "Blätter", "g", "", "bunch"]) {
      expect(isCountedLine({ amount: 2, unit }), unit).toBe(true);
    }
  });
});

describe("the status of an ingredient", () => {
  const status = (foodId: string | undefined, line = { amount: 1, unit: "" }) => haveStatusOf(line, foodId, ["egg", "onion"], ["salt", "extra-virgin-olive-oil", "sugar"], parentOf);

  it("is have for a food you have or a kind of it, staple for one of the pantry basics", () => {
    expect(status("egg")).toBe("have");
    expect(status("red-onion")).toBe("have");
    expect(status("olive-oil", { amount: 100, unit: "ml" })).toBe("staple");
    expect(status("water", { amount: 200, unit: "ml" })).toBe("staple");
  });

  it("is missing for a counted line of a more specific kind than a staple", () => {
    expect(status("palm-sugar", { amount: 100, unit: "g" })).toBe("missing");
  });

  it("is missing for a counted line, neutral for a small measure or a line without a food", () => {
    expect(status("feta", { amount: 200, unit: "g" })).toBe("missing");
    expect(status("dill", { amount: 1, unit: "tsp" })).toBe("neutral");
    expect(status(undefined)).toBe("neutral");
  });

  it("is neutral for a line that does not count, whatever you have, as the server counts", () => {
    expect(status("egg", { amount: 0, unit: "" })).toBe("neutral");
    expect(status("onion", { amount: 1, unit: "pinch" })).toBe("neutral");
    expect(status("salt", { amount: 1, unit: "pinch" })).toBe("neutral");
  });
});

describe("the foods of the URL", () => {
  it("reads comma separated ids, each once, and drops empty ones", () => {
    expect(parseHaveFoods("egg,spinach,,egg, feta ")).toEqual(["egg", "spinach", "feta"]);
    expect(parseHaveFoods(null)).toEqual([]);
  });

  it("keeps at most 50 foods", () => {
    expect(parseHaveFoods(Array.from({ length: 60 }, (_, index) => `f${index}`).join(","))).toHaveLength(50);
  });
});
