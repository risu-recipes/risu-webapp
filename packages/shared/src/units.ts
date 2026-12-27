/** Unit spellings (en, de) and metric/imperial conversion; counts and unknowns never convert */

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

/** Spoons are alike in both systems, so stay as written */
export type MeasureSystem = "metric" | "imperial" | "spoon";

export interface MeasureUnit {
  dimension: Dimension;
  system: MeasureSystem;
  /** Grams or ml per unit */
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

/** Matched lowercase, without dots, single spaces (see `parseUnit`) */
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

/** US: "t" teaspoon, "T" tablespoon. Checked before lowercasing. */
export const CASE_SENSITIVE_ALIASES: Record<string, UnitId> = {
  t: "tsp",
  T: "tbsp",
  Tb: "tbsp",
  Tbl: "tbsp",
};

const ALIAS_TO_UNIT = new Map<string, UnitId>(UNIT_IDS.flatMap((id) => UNIT_ALIASES[id].map((alias) => [alias, id] as const)));

/** "Fl. Oz." -> "fl oz" */
function normalize(text: string): string {
  return text.toLowerCase().replaceAll(".", " ").replace(/\s+/g, " ").trim();
}

/** "EL", "tbsp." -> "tbsp"; undefined if unknown (stays as written) */
export function parseUnit(text: string): UnitId | undefined {
  const trimmed = text.trim().replace(/\.$/, "");
  // hasOwn: a unit such as "constructor" must not find Object.prototype members
  const caseSensitive = Object.hasOwn(CASE_SENSITIVE_ALIASES, trimmed) ? CASE_SENSITIVE_ALIASES[trimmed] : undefined;
  return caseSensitive ?? ALIAS_TO_UNIT.get(normalize(text));
}

/**
 * Words before a unit that change its size ("heaped"), as a factor. Only used for weighing: on screen the unit
 * stays as written.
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

/** One of the thing, weighed like a piece. Not "piece" aliases, so shown as written. */
export const PIECE_WORDS = new Set(["bean", "beans", "pod", "pods", "stalk", "stalks", "stick", "sticks", "knob", "knobs", "head", "heads", "ear", "ears", "fillet", "fillets", "wheel", "ball", "balls", "bulb", "bulbs", "root", "roots", "sheet", "sheets", "schote", "schoten", "stange", "stangen", "stiel", "stiele", "knolle", "knollen", "kopf", "köpfe", "kugel", "kugeln", "filet", "filets", "platte", "platten", "rolle", "rollen"]);

export interface SizedUnit {
  unit: UnitId;
  /** 1 without size words */
  factor: number;
}

/** "heaped tbsp" -> tbsp × 1.5, "Bean" -> piece; undefined if unknown */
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

export type UnitSystem = (typeof unitSystems)[number];

export const unitSystems = ["original", "metric", "imperial"] as const;

export interface ConvertedQuantity {
  amount: number;
  unit: MeasureUnitId;
}

/** `digits` decimals */
export function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export interface ConvertOptions {
  /** Scaled or summed, not the author's */
  adjusted?: boolean;
}

/**
 * Picks the unit that fits the size. Undefined when the amount stays as written: counted and unknown units,
 * spoons, and the author's own amounts already in `system`. Adjusted spoons become cups only in the imperial view.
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

/** The original view keeps the author's system; spoons stay spoons in the metric view */
export function targetSystem(own: MeasureSystem, view: UnitSystem): MeasureSystem {
  return view === "original" || (own === "spoon" && view === "metric") ? own : view;
}

/** From g or ml, rounded as a cook would. `precise` rounds less, for originally metric amounts. */
export function fromBase(base: number, dimension: Dimension, system: MeasureSystem, { precise = false } = {}): ConvertedQuantity {
  if (system === "metric") {
    return toMetric(base, dimension, precise);
  }
  return dimension === "volume" ? toVolume(base, system === "spoon" ? SPOONS : IMPERIAL_VOLUMES) : toOunces(base);
}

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
  // Positive never rounds to 0
  return { amount: rounded || Math.max(roundTo(base, 2), 0.01), unit: small };
}

/** Allowed fractions per imperial unit */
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
 * For example 1.48 cups becomes 1 1/2. Ties round up, amounts from 10 on are whole, and a positive amount never
 * becomes 0.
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

/** Ordered from small to large; `from` is how many of the previous unit fill this one (4 tbsp make 1/4 cup) */
const SPOONS: { unit: MeasureUnitId; from: number }[] = [
  { unit: "tsp", from: 0 },
  { unit: "tbsp", from: 3 },
];
const IMPERIAL_VOLUMES: { unit: MeasureUnitId; from: number }[] = [...SPOONS, { unit: "cup", from: 4 }, { unit: "quart", from: 4 }, { unit: "gallon", from: 4 }];

/** Step up while it fills the next unit (3 tsp -> 1 tbsp) */
function toVolume(base: number, units: { unit: MeasureUnitId; from: number }[]): ConvertedQuantity {
  let index = 0;
  let amount = roundToFraction(base / MEASURE_UNITS[units[0].unit].factor, units[0].unit);
  while (index + 1 < units.length && amount >= units[index + 1].from) {
    index++;
    amount = roundToFraction(base / MEASURE_UNITS[units[index].unit].factor, units[index].unit);
  }
  return { amount, unit: units[index].unit };
}

/** lb from 16 oz; below 1/4 oz decimals, as 1 g is far below the smallest fraction */
function toOunces(base: number): ConvertedQuantity {
  const ounces = base / MEASURE_UNITS.oz.factor;
  if (ounces < 1 / 4) {
    return { amount: Math.max(roundTo(ounces, 2), 0.01), unit: "oz" };
  }
  const amount = roundToFraction(ounces, "oz");
  return amount >= 16 ? { amount: roundToFraction(base / MEASURE_UNITS.lb.factor, "lb"), unit: "lb" } : { amount, unit: "oz" };
}

/** Single-character fractions in amounts and times */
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

/** For regex character classes */
export const FRACTION_CHARS = Object.keys(FRACTION_GLYPHS).join("");

const KITCHEN_FRACTIONS = ["⅛", "¼", "⅓", "⅜", "½", "⅔", "¾"];

/** 1.5 -> "1 ½", 0.75 -> "¾"; else `formatNumber` */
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
