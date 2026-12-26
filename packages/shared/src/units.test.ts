import { CASE_SENSITIVE_ALIASES, convertQuantity, formatFraction, fromBase, parseSizedUnit, parseUnit, PIECE_WORDS, roundTo, roundToFraction, UNIT_ALIASES, UNIT_IDS, UNIT_SIZE_WORDS } from "./units";

describe("unit list", () => {
  it("gives every spelling to one unit only", () => {
    const aliases = UNIT_IDS.flatMap((id) => UNIT_ALIASES[id]);
    expect(new Set(aliases).size).toBe(aliases.length);
  });

  it("writes spellings as parseUnit compares them", () => {
    for (const alias of UNIT_IDS.flatMap((id) => UNIT_ALIASES[id])) {
      expect(alias).toBe(alias.toLowerCase().replace(/\s+/g, " ").trim());
      expect(alias).not.toContain(".");
    }
  });
});
describe("parseSizedUnit", () => {
  it.each([
    ["tbsp", { unit: "tbsp", factor: 1 }],
    ["heaped tbsp", { unit: "tbsp", factor: 1.5 }],
    ["Heaped Tablespoon", { unit: "tbsp", factor: 1.5 }],
    ["gehäufter EL", { unit: "tbsp", factor: 1.5 }],
    ["gestr. TL", { unit: "tsp", factor: 1 }],
    ["geh. EL", { unit: "tbsp", factor: 1.5 }],
    ["gestrichener TL", { unit: "tsp", factor: 1 }],
    ["generous splash", { unit: "splash", factor: 2 }],
    ["großzügiger Schuss", { unit: "splash", factor: 2 }],
    ["kleine", { unit: "piece", factor: 0.75 }],
    ["large", { unit: "piece", factor: 1.5 }],
    ["Bean", { unit: "piece", factor: 1 }],
    ["stalk", { unit: "piece", factor: 1 }],
    ["Schote", { unit: "piece", factor: 1 }],
    ["sheet", { unit: "piece", factor: 1 }],
    ["", undefined],
    ["servings", undefined],
    ["heaped servings", undefined],
  ])("reads %j as %j", (text, expected) => {
    expect(parseSizedUnit(text)).toEqual(expected);
  });

  it("keeps size and piece words apart from the spellings of units", () => {
    const aliases = new Set(UNIT_IDS.flatMap((id) => UNIT_ALIASES[id]));
    for (const word of [...Object.keys(UNIT_SIZE_WORDS), ...PIECE_WORDS]) expect(aliases.has(word)).toBe(false);
  });

  it("leaves the unit as written for display", () => {
    expect(parseUnit("heaped tbsp")).toBeUndefined();
    expect(parseUnit("Bean")).toBeUndefined();
  });
});

describe("roundTo", () => {
  it("rounds to the given decimals without float noise", () => {
    expect(roundTo(0.1 + 0.2, 1)).toBe(0.3);
    expect(roundTo(12.345, 2)).toBe(12.35);
    expect(roundTo(2.25, 0)).toBe(2);
  });
});

describe("parseUnit", () => {
  it.each([
    ["g", "g"],
    ["Gramm", "g"],
    ["kg", "kg"],
    ["EL", "tbsp"],
    ["Tbsp.", "tbsp"],
    ["tablespoons", "tbsp"],
    ["TL", "tsp"],
    ["Teelöffel", "tsp"],
    ["Fl. Oz.", "floz"],
    ["fluid ounces", "floz"],
    ["Cups", "cup"],
    ["Tasse", "cup"],
    ["lbs", "lb"],
    ["Prise", "pinch"],
    ["Msp.", "knifeTip"],
    ["dash", "dash"],
    ["Spritzer", "dash"],
    ["splash", "splash"],
    ["Schuss", "splash"],
    ["Zehen", "clove"],
    ["Gallonen", "gallon"],
    ["knife tips", "knifeTip"],
    ["  ml  ", "ml"],
  ])("reads %j as %s", (text, unit) => {
    expect(parseUnit(text)).toBe(unit);
  });

  it("tells a US teaspoon t from a tablespoon T", () => {
    expect(parseUnit("t")).toBe("tsp");
    expect(parseUnit("T")).toBe("tbsp");
    expect(Object.keys(CASE_SENSITIVE_ALIASES)).toContain("Tb");
  });

  it("knows nothing of empty or unknown units", () => {
    expect(parseUnit("")).toBeUndefined();
    expect(parseUnit("servings")).toBeUndefined();
    expect(parseUnit("handful of")).toBeUndefined();
  });

  it.each(["constructor", "toString", "__proto__", "hasOwnProperty"])("does not take the object member %j for a unit", (text) => {
    expect(parseUnit(text)).toBeUndefined();
  });
});

describe("convertQuantity", () => {
  it("keeps everything in the original view", () => {
    expect(convertQuantity(1, "cup", "original")).toBeUndefined();
  });

  it("converts imperial weights and volumes to metric", () => {
    expect(convertQuantity(8, "oz", "metric")).toEqual({ amount: 225, unit: "g" });
    expect(convertQuantity(1, "cup", "metric")).toEqual({ amount: 235, unit: "ml" });
    expect(convertQuantity(2.5, "lb", "metric")).toEqual({ amount: 1.13, unit: "kg" });
    expect(convertQuantity(1, "gallon", "metric")).toEqual({ amount: 3.79, unit: "l" });
    expect(convertQuantity(0.25, "oz", "metric")).toEqual({ amount: 7.1, unit: "g" });
  });

  it("converts metric weights to ounces, and pounds from a pound on", () => {
    expect(convertQuantity(200, "g", "imperial")).toEqual({ amount: 7, unit: "oz" });
    expect(convertQuantity(1, "kg", "imperial")).toEqual({ amount: 2.25, unit: "lb" });
  });

  it("steps up to the next unit when rounding fills it", () => {
    expect(convertQuantity(450, "g", "imperial")).toEqual({ amount: 1, unit: "lb" });
    expect(convertQuantity(14.6, "ml", "imperial")).toEqual({ amount: 1, unit: "tbsp" });
    expect(convertQuantity(59, "ml", "imperial")).toEqual({ amount: 0.25, unit: "cup" });
  });

  it("converts metric volumes to spoons when small, cups otherwise", () => {
    expect(convertQuantity(5, "ml", "imperial")).toEqual({ amount: 1, unit: "tsp" });
    expect(convertQuantity(30, "ml", "imperial")).toEqual({ amount: 2, unit: "tbsp" });
    expect(convertQuantity(250, "ml", "imperial")).toEqual({ amount: 1, unit: "cup" });
    expect(convertQuantity(350, "ml", "imperial")).toEqual({ amount: 1.5, unit: "cup" });
    expect(convertQuantity(700, "ml", "imperial")).toEqual({ amount: 3, unit: "cup" });
  });

  it("converts large volumes to quarts and gallons", () => {
    expect(convertQuantity(1, "l", "imperial")).toEqual({ amount: 1, unit: "quart" });
    expect(convertQuantity(2, "l", "imperial")).toEqual({ amount: 2, unit: "quart" });
    expect(convertQuantity(4, "l", "imperial")).toEqual({ amount: 1, unit: "gallon" });
    expect(convertQuantity(10, "l", "imperial")).toEqual({ amount: 2.75, unit: "gallon" });
  });

  it("shows small weights in decimal ounces instead of rounding them up to a quarter ounce", () => {
    expect(convertQuantity(1, "g", "imperial")).toEqual({ amount: 0.04, unit: "oz" });
    expect(convertQuantity(3.5, "g", "imperial")).toEqual({ amount: 0.12, unit: "oz" });
    expect(convertQuantity(0.1, "g", "imperial")).toEqual({ amount: 0.01, unit: "oz" });
    expect(convertQuantity(7, "g", "imperial")).toEqual({ amount: 0.25, unit: "oz" });
  });

  it("picks grams or kilograms, millilitres or litres by size", () => {
    expect(convertQuantity(40, "oz", "metric")).toEqual({ amount: 1.13, unit: "kg" });
    expect(convertQuantity(0.01, "oz", "metric")).toEqual({ amount: 285, unit: "mg" });
    expect(convertQuantity(5, "cup", "metric")).toEqual({ amount: 1.18, unit: "l" });
    expect(convertQuantity(0.01, "floz", "metric")).toEqual({ amount: 0.3, unit: "ml" });
  });

  it("keeps spoons, counted and unknown units, and units already in the system", () => {
    expect(convertQuantity(2, "EL", "imperial")).toBeUndefined();
    expect(convertQuantity(1, "tsp", "metric")).toBeUndefined();
    expect(convertQuantity(1, "Prise", "metric")).toBeUndefined();
    expect(convertQuantity(2, "Stück", "imperial")).toBeUndefined();
    expect(convertQuantity(3, "", "metric")).toBeUndefined();
    expect(convertQuantity(200, "g", "metric")).toBeUndefined();
    expect(convertQuantity(1, "cup", "imperial")).toBeUndefined();
  });

  it("keeps amounts that are to taste", () => {
    expect(convertQuantity(0, "g", "imperial")).toBeUndefined();
    expect(convertQuantity(0, "g", "original", { adjusted: true })).toBeUndefined();
  });
});

describe("convertQuantity with an adjusted amount", () => {
  const adjusted = { adjusted: true };

  it("picks the unit by size in the author's system in the original view", () => {
    expect(convertQuantity(1500, "g", "original", adjusted)).toEqual({ amount: 1.5, unit: "kg" });
    expect(convertQuantity(0.5, "kg", "original", adjusted)).toEqual({ amount: 500, unit: "g" });
    expect(convertQuantity(1200, "ml", "original", adjusted)).toEqual({ amount: 1.2, unit: "l" });
    expect(convertQuantity(4, "dl", "original", adjusted)).toEqual({ amount: 400, unit: "ml" });
    expect(convertQuantity(0.5, "g", "original", adjusted)).toEqual({ amount: 500, unit: "mg" });
    expect(convertQuantity(24, "oz", "original", adjusted)).toEqual({ amount: 1.5, unit: "lb" });
    expect(convertQuantity(0.25, "lb", "original", adjusted)).toEqual({ amount: 4, unit: "oz" });
    expect(convertQuantity(0.125, "cup", "original", adjusted)).toEqual({ amount: 2, unit: "tbsp" });
    expect(convertQuantity(6, "cups", "original", adjusted)).toEqual({ amount: 1.5, unit: "quart" });
  });

  it("does the same for units already in the view", () => {
    expect(convertQuantity(1500, "g", "metric", adjusted)).toEqual({ amount: 1.5, unit: "kg" });
    expect(convertQuantity(32, "oz", "imperial", adjusted)).toEqual({ amount: 2, unit: "lb" });
  });

  it("keeps spoons as spoons, except for cups in the imperial view", () => {
    expect(convertQuantity(6, "tsp", "original", adjusted)).toEqual({ amount: 2, unit: "tbsp" });
    expect(convertQuantity(0.5, "EL", "metric", adjusted)).toEqual({ amount: 1.5, unit: "tsp" });
    expect(convertQuantity(16, "tbsp", "metric", adjusted)).toEqual({ amount: 16, unit: "tbsp" });
    expect(convertQuantity(16, "tbsp", "imperial", adjusted)).toEqual({ amount: 1, unit: "cup" });
  });

  it("keeps scaled spoons close to the amount", () => {
    expect(convertQuantity(0.25 * 1.5, "tsp", "original", adjusted)).toEqual({ amount: 0.375, unit: "tsp" });
    expect(convertQuantity(3.75, "tsp", "original", adjusted)).toEqual({ amount: 1.25, unit: "tbsp" });
    // Every quarter teaspoon up to 10 tablespoons: the shown amount is at most an eighth off
    for (let quarters = 1; quarters <= 120; quarters++) {
      const shown = convertQuantity(quarters / 4, "tsp", "original", adjusted)!;
      const teaspoons = shown.amount * (shown.unit === "tbsp" ? 3 : 1);
      expect(Math.abs(teaspoons / (quarters / 4) - 1)).toBeLessThan(0.125);
    }
  });

  it("never shows nothing for a tiny amount", () => {
    expect(convertQuantity(0.00001, "g", "original", adjusted)).toEqual({ amount: 0.1, unit: "mg" });
    expect(convertQuantity(0.001, "ml", "original", adjusted)).toEqual({ amount: 0.01, unit: "ml" });
  });

  it("rounds as a cook would, in whole grams when they were metric already", () => {
    expect(convertQuantity(246.4, "g", "original", adjusted)).toEqual({ amount: 246, unit: "g" });
    expect(convertQuantity(10.5, "g", "original", adjusted)).toEqual({ amount: 10.5, unit: "g" });
    expect(convertQuantity(1234, "g", "metric", adjusted)).toEqual({ amount: 1.23, unit: "kg" });
    expect(convertQuantity(9.87, "oz", "metric", adjusted)).toEqual({ amount: 280, unit: "g" });
    expect(convertQuantity(2 / 3, "cup", "original", adjusted)).toEqual({ amount: 2 / 3, unit: "cup" });
  });

  it("keeps counted and unknown units as written", () => {
    expect(convertQuantity(6, "Prise", "original", adjusted)).toBeUndefined();
    expect(convertQuantity(6, "handful", "metric", adjusted)).toBeUndefined();
    expect(convertQuantity(6, "", "imperial", adjusted)).toBeUndefined();
  });
});

describe("roundToFraction", () => {
  it("rounds to the parts a unit is measured in", () => {
    expect(roundToFraction(1.48, "cup")).toBe(1.5);
    expect(roundToFraction(0.3, "cup")).toBeCloseTo(1 / 3);
    expect(roundToFraction(2.45, "tbsp")).toBe(2.5);
    expect(roundToFraction(4 / 3, "tbsp")).toBeCloseTo(4 / 3);
    expect(roundToFraction(0.375, "tsp")).toBe(0.375);
    expect(roundToFraction(0.1, "tsp")).toBe(0.125);
  });

  it("rounds up when an amount is right between two parts", () => {
    expect(roundToFraction(1.125, "cup")).toBe(1.25);
    expect(roundToFraction(0.1875, "tsp")).toBe(0.25);
  });

  it("uses whole numbers from 10 on and never rounds to nothing", () => {
    expect(roundToFraction(12.4, "cup")).toBe(12);
    expect(roundToFraction(0.01, "tsp")).toBe(0.125);
  });

  it("keeps zero at zero", () => {
    expect(roundToFraction(0, "oz")).toBe(0);
    expect(roundToFraction(-1, "tsp")).toBe(0);
  });
});

describe("formatFraction", () => {
  it("writes kitchen fractions", () => {
    expect(formatFraction(1.5)).toBe("1 ½");
    expect(formatFraction(0.75)).toBe("¾");
    expect(formatFraction(2)).toBe("2");
    expect(formatFraction(1 / 3)).toBe("⅓");
    expect(formatFraction(0.375)).toBe("⅜");
  });

  it("writes other numbers with the given formatter", () => {
    expect(formatFraction(1.13, (value) => String(value).replace(".", ","))).toBe("1,13");
  });
});

describe("fromBase", () => {
  it("rounds a total in grams or millilitres into the system", () => {
    expect(fromBase(653, "mass", "metric")).toEqual({ amount: 655, unit: "g" });
    expect(fromBase(653, "mass", "imperial")).toEqual({ amount: 1.5, unit: "lb" });
    expect(fromBase(1500, "volume", "metric")).toEqual({ amount: 1.5, unit: "l" });
    expect(fromBase(1500, "volume", "imperial")).toEqual({ amount: 1.5, unit: "quart" });
    expect(fromBase(15, "volume", "spoon")).toEqual({ amount: 1, unit: "tbsp" });
  });
});
