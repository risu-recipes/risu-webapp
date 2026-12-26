/**
 * Every unit the app knows, how recipes write them (English and German), and conversion between
 * metric and US customary ("imperial") units. Measures (weight and volume) convert; counted units
 * ("pinch", "clove") and unknown ones never change. The names shown to people live in the web's i18n.
 */

export type MeasureUnitId =
  | "mg" | "g" | "kg" |
  "oz" | "lb" |
  "ml" | "cl" | "dl" | "l" |
  "tsp" | "tbsp" |
  "floz" | "cup" | "pint" | "quart" | "gallon";

export type CountUnitId =
  | "pinch" | "dash" | "splash" | "knifeTip" |
  "piece" | "clove" | "bunch" | "sprig" | "slice" | "handful" |
  "can" | "pack" | "cube" | "container";

export type UnitId = MeasureUnitId | CountUnitId;

export type Dimension = "mass" | "volume";

/**
 * metric and imperial units convert to the other system; spoons are used the
 * same way in both, so they stay as written.
 */
export type MeasureSystem = "metric" | "imperial" | "spoon";

export interface MeasureUnit {
  dimension: Dimension;
  system: MeasureSystem;
  /** How many grams (mass) or millilitres (volume) one unit is. */
  factor: number;
}

export const MEASURE_UNITS: Record<MeasureUnitId, MeasureUnit> = {
  mg: { dimension: "mass", system: "metric", factor: 0.001 },
  g: { dimension: "mass", system: "metric", factor: 1 },
  kg: { dimension: "mass", system: "metric", factor: 1000 },
  oz: { dimension: "mass", system: "imperial", factor: 28.349523125 },
  lb: { dimension: "mass", system: "imperial", factor: 453.59237 },
  ml: { dimension: "volume", system: "metric", factor: 1 },
  cl: { dimension: "volume", system: "metric", factor: 10 },
  dl: { dimension: "volume", system: "metric", factor: 100 },
  l: { dimension: "volume", system: "metric", factor: 1000 },
  tsp: { dimension: "volume", system: "spoon", factor: 4.92892159375 },
  tbsp: { dimension: "volume", system: "spoon", factor: 14.78676478125 },
  floz: { dimension: "volume", system: "imperial", factor: 29.5735295625 },
  cup: { dimension: "volume", system: "imperial", factor: 236.5882365 },
  pint: { dimension: "volume", system: "imperial", factor: 473.176473 },
  quart: { dimension: "volume", system: "imperial", factor: 946.352946 },
  gallon: { dimension: "volume", system: "imperial", factor: 3785.411784 },
};

export const COUNT_UNIT_IDS: CountUnitId[] = [
  "pinch",
  "dash",
  "splash",
  "knifeTip",
  "piece",
  "clove",
  "bunch",
  "sprig",
  "slice",
  "handful",
  "can",
  "pack",
  "cube",
  "container",
];

export const UNIT_IDS: UnitId[] = [
  ...(Object.keys(MEASURE_UNITS) as MeasureUnitId[]),
  ...COUNT_UNIT_IDS,
];

export function isMeasureUnit(id: UnitId): id is MeasureUnitId {
  return Object.hasOwn(MEASURE_UNITS, id);
}

/**
 * How units are written in recipes, in English and German. Matched after
 * lowercasing, without dots and with single spaces (see `parseUnit`).
 */
export const UNIT_ALIASES: Record<UnitId, string[]> = {
  mg: ["mg", "milligram", "milligrams", "milligramm"],
  g: ["g", "gr", "gram", "grams", "gramm", "gramme", "grammes"],
  kg: ["kg", "kilo", "kilos", "kilogram", "kilograms", "kilogramm"],
  oz: ["oz", "ounce", "ounces", "unze", "unzen"],
  lb: ["lb", "lbs", "pound", "pounds"],
  ml: ["ml", "milliliter", "milliliters", "millilitre", "millilitres"],
  cl: ["cl", "centiliter", "centiliters", "centilitre", "centilitres", "zentiliter"],
  dl: ["dl", "deciliter", "deciliters", "decilitre", "decilitres", "deziliter"],
  l: ["l", "liter", "liters", "litre", "litres", "ltr"],
  tsp: ["tsp", "tsps", "teaspoon", "teaspoons", "tl", "teelöffel", "teel"],
  tbsp: ["tbsp", "tbsps", "tbs", "tablespoon", "tablespoons", "el", "esslöffel", "essl"],
  floz: ["fl oz", "floz", "fluid ounce", "fluid ounces"],
  cup: ["cup", "cups", "c", "tasse", "tassen"],
  pint: ["pint", "pints", "pt"],
  quart: ["quart", "quarts", "qt"],
  gallon: ["gallon", "gallons", "gal", "gallone", "gallonen"],
  pinch: ["pinch", "pinches", "prise", "prisen"],
  dash: ["dash", "dashes", "spritzer"],
  splash: ["splash", "splashes", "schuss", "schuß"],
  knifeTip: ["msp", "messerspitze", "messerspitzen", "knife tip", "knife tips"],
  piece: ["piece", "pieces", "pc", "pcs", "stück", "stk", "st"],
  clove: ["clove", "cloves", "zehe", "zehen"],
  bunch: ["bunch", "bunches", "bund", "bünde"],
  sprig: ["sprig", "sprigs", "zweig", "zweige", "zweiglein"],
  slice: ["slice", "slices", "scheibe", "scheiben"],
  handful: ["handful", "handfuls", "handvoll"],
  can: ["can", "cans", "tin", "tins", "dose", "dosen"],
  pack: ["pack", "packs", "package", "packages", "packet", "packets", "pkg", "packung", "packungen", "päckchen", "pck", "pkt"],
  cube: ["cube", "cubes", "würfel"],
  container: ["container", "containers", "tub", "tubs", "becher"],
};

/**
 * Spellings whose case matters: in US recipes "t" is a teaspoon and "T" a
 * tablespoon. Checked before lowercasing.
 */
export const CASE_SENSITIVE_ALIASES: Record<string, UnitId> = {
  t: "tsp",
  T: "tbsp",
  Tb: "tbsp",
  Tbl: "tbsp",
};

const ALIAS_TO_UNIT = new Map<string, UnitId>(UNIT_IDS.flatMap((id) => UNIT_ALIASES[id].map((alias) => [alias, id] as const)));

/** Lowercase, without dots, with single spaces: "Fl. Oz." -> "fl oz". */
function normalize(text: string): string {
  return text.toLowerCase().replaceAll(".", " ").replace(/\s+/g, " ").trim();
}

/**
 * The unit a recipe means by `text`, e.g. "EL", "tbsp." or "Tablespoons" -> "tbsp". Undefined for an
 * empty or unknown unit, which then stays as written.
 */
export function parseUnit(text: string): UnitId | undefined {
  const trimmed = text.trim().replace(/\.$/, "");
  // hasOwn: a unit such as "constructor" must not find Object.prototype members
  const caseSensitive = Object.hasOwn(CASE_SENSITIVE_ALIASES, trimmed) ? CASE_SENSITIVE_ALIASES[trimmed] : undefined;
  return caseSensitive ?? ALIAS_TO_UNIT.get(normalize(text));
}

/**
 * Words before a unit that make it bigger or smaller ("1 heaped tbsp", "1 gehäufter EL", "a generous splash"), as a
 * factor. Only weighing reads them: the unit stays as written on screen. Matched after lowercasing.
 */
export const UNIT_SIZE_WORDS: Record<string, number> = {
  heaped: 1.5,
  heaping: 1.5,
  rounded: 1.5,
  geh: 1.5,
  gehäuft: 1.5,
  gehäufte: 1.5,
  gehäufter: 1.5,
  gehäuftes: 1.5,
  generous: 2,
  good: 1.5,
  big: 1.5,
  large: 1.5,
  großzügig: 2,
  großzügige: 2,
  großzügiger: 2,
  kräftige: 1.5,
  kräftiger: 1.5,
  guter: 1.5,
  gute: 1.5,
  große: 1.5,
  großer: 1.5,
  großes: 1.5,
  level: 1,
  medium: 1,
  gestr: 1,
  gestrichen: 1,
  gestrichene: 1,
  gestrichener: 1,
  gestrichenes: 1,
  mittelgroße: 1,
  mittelgroßer: 1,
  mittelgroßes: 1,
  scant: 0.75,
  small: 0.75,
  knapp: 0.75,
  knappe: 0.75,
  knapper: 0.75,
  kleine: 0.75,
  kleiner: 0.75,
  kleines: 0.75,
};

/**
 * Words that mean one of the thing itself ("1 vanilla bean", "2 stalks of celery", "1 Schote"), weighed like a piece.
 * Not spellings of "piece" in `UNIT_ALIASES`, so the recipe keeps showing them as written.
 */
export const PIECE_WORDS = new Set(["bean", "beans", "pod", "pods", "stalk", "stalks", "stick", "sticks", "knob", "knobs", "head", "heads", "ear", "ears", "fillet", "fillets", "wheel", "ball", "balls", "bulb", "bulbs", "root", "roots", "sheet", "sheets", "schote", "schoten", "stange", "stangen", "stiel", "stiele", "knolle", "knollen", "kopf", "köpfe", "kugel", "kugeln", "filet", "filets", "platte", "platten", "rolle", "rollen"]);

export interface SizedUnit {
  unit: UnitId;
  /** From the size words before it, 1 without */
  factor: number;
}

/**
 * The unit a recipe means for weighing, with the size words before it: "heaped tbsp" -> tbsp × 1.5, "1 kleine" ->
 * piece × 0.75, "Bean" -> piece. Undefined for an empty or unknown unit.
 */
export function parseSizedUnit(text: string): SizedUnit | undefined {
  const plain = parseUnit(text);
  if (plain) return { unit: plain, factor: 1 };
  const words = normalize(text).split(" ").filter(Boolean);
  let factor = 1;
  let start = 0;
  while (start < words.length && Object.hasOwn(UNIT_SIZE_WORDS, words[start])) factor *= UNIT_SIZE_WORDS[words[start++]];
  const rest = words.slice(start).join(" ");
  if (!rest) return start > 0 ? { unit: "piece", factor } : undefined;
  const unit = parseUnit(rest) ?? (PIECE_WORDS.has(rest) ? "piece" : undefined);
  return unit && { unit, factor };
}

/** How amounts are shown: as the recipe has them, or converted to one system. */
export type UnitSystem = (typeof unitSystems)[number];

export const unitSystems = ["original", "metric", "imperial"] as const;

export interface ConvertedQuantity {
  amount: number;
  unit: MeasureUnitId;
}

/** Rounded to `digits` decimals (1: tenths, as grams and nutrition values are kept) */
export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export interface ConvertOptions {
  /** The amount is not the author's: scaled to other servings or added up from several items */
  adjusted?: boolean;
}

/**
 * The amount in `system` with the unit that fits its size (1500 g -> 1.5 kg), or undefined when it stays
 * exactly as written: counted and unknown units (pinch, piece, ...) always do; an amount the author wrote
 * does in the original view, in a unit that is already in `system`, and for spoons (the same in both
 * systems). Adjusted amounts stay in the author's system in the original view, and spoons stay spoons
 * except in the imperial view, which has cups for them.
 */
export function convertQuantity(amount: number, unit: string, system: UnitSystem, options: ConvertOptions = {}): ConvertedQuantity | undefined {
  if (!(amount > 0)) {
    return undefined;
  }
  const id = parseUnit(unit);
  if (!id || !isMeasureUnit(id)) {
    return undefined;
  }
  const from = MEASURE_UNITS[id];
  const target = targetSystem(from.system, system);
  if (!options.adjusted && (target === from.system || from.system === "spoon")) {
    return undefined;
  }
  return fromBase(amount * from.factor, from.dimension, target, { precise: target === from.system });
}

/** The system an amount in `own` is shown in: the author's in the original view, spoons stay spoons in the metric one */
export function targetSystem(own: MeasureSystem, view: UnitSystem): MeasureSystem {
  return view === "original" || (own === "spoon" && view === "metric") ? own : view;
}

/**
 * Grams or millilitres (`base`) in the units of `system` that fit their size, rounded as a cook would.
 * `precise` rounds less (10.5 g stays, 124 g does not become 125 g), for amounts that were metric to begin with.
 */
export function fromBase(base: number, dimension: Dimension, system: MeasureSystem, { precise = false } = {}): ConvertedQuantity {
  if (system === "metric") {
    return toMetric(base, dimension, precise);
  }
  return dimension === "volume" ? toVolume(base, system === "spoon" ? SPOONS : IMPERIAL_VOLUMES) : toOunces(base);
}

/** Grams or millilitres, rounded as a cook would write them. */
function roundMetric(value: number, precise: boolean): number {
  if (value < (precise ? 100 : 10)) {
    return roundTo(value, 1);
  }
  if (value < 100 || precise) {
    return Math.round(value);
  }
  return Math.round(value / 5) * 5;
}

function toMetric(base: number, dimension: Dimension, precise: boolean): ConvertedQuantity {
  const small = dimension === "mass" ? "g" : "ml";
  const large = dimension === "mass" ? "kg" : "l";
  const rounded = roundMetric(base, precise);
  if (rounded >= 1000) {
    return { amount: roundTo(base / 1000, 2), unit: large };
  }
  if (rounded < 1 && dimension === "mass") {
    return { amount: Math.max(roundMetric(base * 1000, precise), 0.1), unit: "mg" };
  }
  // Never rounds a positive amount down to nothing
  return { amount: rounded || Math.max(roundTo(base, 2), 0.01), unit: small };
}

/** The parts of a whole each imperial unit is measured in. */
const FRACTIONS: Partial<Record<MeasureUnitId, number[]>> = {
  tsp: [1 / 8, 1 / 4, 1 / 3, 3 / 8, 1 / 2, 2 / 3, 3 / 4],
  // A third is one teaspoon, so whole teaspoons stay exact
  tbsp: [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4],
  cup: [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4],
  quart: [1 / 4, 1 / 2, 3 / 4],
  gallon: [1 / 4, 1 / 2, 3 / 4],
  oz: [1 / 4, 1 / 2, 3 / 4],
  lb: [1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4],
};

/**
 * `value` rounded to the nearest part the unit is measured in, e.g. 1.48 cups -> 1 1/2, and up when it is right
 * between two. From 10 on, whole numbers. Never rounds a positive amount down to nothing; nothing stays nothing.
 */
export function roundToFraction(value: number, unit: MeasureUnitId): number {
  if (!(value > 0)) {
    return 0;
  }
  if (value >= 10) {
    return Math.round(value);
  }
  const parts = FRACTIONS[unit] ?? [1 / 2];
  const whole = Math.floor(value);
  const candidates = [0, ...parts, 1].map((part) => whole + part);
  const nearest = candidates.reduce((best, candidate) => (Math.abs(candidate - value) < Math.abs(best - value) + 1e-9 ? candidate : best));
  return nearest > 0 ? nearest : parts[0];
}

/** Volume units from small to large, each with how many of the previous one fill it (4 tbsp make 1/4 cup). */
const SPOONS: { unit: MeasureUnitId; from: number }[] = [
  { unit: "tsp", from: 0 },
  { unit: "tbsp", from: 3 },
];
const IMPERIAL_VOLUMES: { unit: MeasureUnitId; from: number }[] = [...SPOONS, { unit: "cup", from: 4 }, { unit: "quart", from: 4 }, { unit: "gallon", from: 4 }];

/** Starts at the smallest unit and steps up while the rounded amount fills the next one (3 tsp -> 1 tbsp). */
function toVolume(base: number, units: { unit: MeasureUnitId; from: number }[]): ConvertedQuantity {
  let index = 0;
  let amount = roundToFraction(base / MEASURE_UNITS[units[0].unit].factor, units[0].unit);
  while (index + 1 < units.length && amount >= units[index + 1].from) {
    index++;
    amount = roundToFraction(base / MEASURE_UNITS[units[index].unit].factor, units[index].unit);
  }
  return { amount, unit: units[index].unit };
}

/** Ounces, pounds from 16 oz on. Below a quarter ounce in decimals, as 1 g is far from the smallest fraction. */
function toOunces(base: number): ConvertedQuantity {
  const ounces = base / MEASURE_UNITS.oz.factor;
  if (ounces < 1 / 4) {
    return { amount: Math.max(roundTo(ounces, 2), 0.01), unit: "oz" };
  }
  const amount = roundToFraction(ounces, "oz");
  return amount >= 16 ? { amount: roundToFraction(base / MEASURE_UNITS.lb.factor, "lb"), unit: "lb" } : { amount, unit: "oz" };
}

/** Every fraction that is one character, with its value: what amounts and times may be written with */
export const FRACTION_GLYPHS: Record<string, number> = {
  "¼": 1 / 4,
  "½": 1 / 2,
  "¾": 3 / 4,
  "⅐": 1 / 7,
  "⅑": 1 / 9,
  "⅒": 1 / 10,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅕": 1 / 5,
  "⅖": 2 / 5,
  "⅗": 3 / 5,
  "⅘": 4 / 5,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
};

/** The same characters in a row, for the brackets of a regular expression */
export const FRACTION_CHARS = Object.keys(FRACTION_GLYPHS).join("");

/** The ones amounts are rounded to and shown with */
const KITCHEN_FRACTIONS = ["⅛", "¼", "⅓", "⅜", "½", "⅔", "¾"];

/**
 * A kitchen fraction, e.g. 1.5 -> "1 ½", 0.75 -> "¾"; other numbers as `formatNumber` writes them
 * (the web passes its locale-aware one).
 */
export function formatFraction(value: number, formatNumber: (value: number) => string = String): string {
  const whole = Math.floor(value);
  const part = value - whole;
  if (part < 1e-6) {
    return formatNumber(whole);
  }
  const glyph = KITCHEN_FRACTIONS.find((fraction) => Math.abs(FRACTION_GLYPHS[fraction] - part) < 1e-6);
  if (!glyph) {
    return formatNumber(value);
  }
  return whole ? `${formatNumber(whole)} ${glyph}` : glyph;
}
