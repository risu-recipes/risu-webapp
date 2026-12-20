import { parseUnit } from "@risu/shared/units";
import { oneLine } from "./text";

export interface ParsedIngredient {
  name: string;
  amount: number;
  unit: string;
  info?: string;
}

const glyphs: Record<string, number> = {
  "\u00BC": 1 / 4,
  "\u00BD": 1 / 2,
  "\u00BE": 3 / 4,
  "\u2150": 1 / 7,
  "\u2151": 1 / 9,
  "\u2152": 1 / 10,
  "\u2153": 1 / 3,
  "\u2154": 2 / 3,
  "\u2155": 1 / 5,
  "\u2156": 2 / 5,
  "\u2157": 3 / 5,
  "\u2158": 4 / 5,
  "\u2159": 1 / 6,
  "\u215A": 5 / 6,
  "\u215B": 1 / 8,
  "\u215C": 3 / 8,
  "\u215D": 5 / 8,
  "\u215E": 7 / 8,
};
const glyphClass = Object.keys(glyphs).join("");

// A mixed number ("1 1/2", "1½"), a fraction, a decimal or a lone glyph, from the start of the text
const quantity = new RegExp(`^(\\d+\\s+\\d+/\\d+|\\d+\\s*[${glyphClass}]|\\d+/\\d+|\\d+(?:[.,]\\d+)?|[${glyphClass}])`);
// "2-3", "2 to 3" and "2 bis 3": the second number is dropped
const rangeEnd = new RegExp(`^\\s*(?:[-\\u2013\\u2014]|to|bis)\\s*(?:\\d+\\s+\\d+/\\d+|\\d+\\s*[${glyphClass}]|\\d+/\\d+|\\d+(?:[.,]\\d+)?|[${glyphClass}])`, "i");

function numberOf(text: string): number | undefined {
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(text);
  if (mixed) {
    return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  }
  const fraction = /^(\d+)\/(\d+)$/.exec(text);
  if (fraction) {
    return Number(fraction[2]) === 0 ? undefined : Number(fraction[1]) / Number(fraction[2]);
  }
  const withGlyph = new RegExp(`^(\\d*)\\s*([${glyphClass}])$`).exec(text);
  if (withGlyph) {
    return Number(withGlyph[1] || 0) + glyphs[withGlyph[2]!]!;
  }
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) ? value : undefined;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** The first comma outside brackets, which separates the ingredient from how it is prepared */
function topLevelComma(text: string): number {
  let depth = 0;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === "(") {
      depth++;
    } else if (char === ")") {
      depth = Math.max(0, depth - 1);
    } else if (char === "," && depth === 0) {
      return index;
    }
  }
  return -1;
}

/**
 * Splits "1 1/2 cups flour, sifted" into amount, unit and name (and info). Only a leading number counts as an amount,
 * and a unit only when the app knows it ("2 large eggs" stays two of "large eggs"). Anything else is kept whole as the name.
 */
export function parseIngredient(raw: string): ParsedIngredient {
  const text = oneLine(raw);
  const whole: ParsedIngredient = { name: text, amount: 0, unit: "" };
  const match = quantity.exec(text);
  if (!match) {
    return whole;
  }
  const amount = numberOf(match[1]!);
  if (amount === undefined || amount <= 0) {
    return whole;
  }
  let rest = text.slice(match[0].length);
  const range = rangeEnd.exec(rest);
  if (range) {
    rest = rest.slice(range[0].length);
  }
  rest = rest.trim();

  let unit = "";
  // "200g" glued to the number, "fl oz" as two words, then one word
  const glued = /^([^\d\s.,()]+)\.?(?=\s|$)/.exec(rest);
  const twoWords = /^(\S+\s+\S+?)\.?(?=\s|$)/.exec(rest);
  const known = (candidate: string | undefined) => (candidate ? parseUnit(candidate) : undefined);
  const twoWordUnit = known(twoWords?.[1]);
  if (twoWordUnit && twoWords) {
    unit = twoWordUnit;
    rest = rest.slice(twoWords[0].length);
  } else if (glued && known(glued[1])) {
    unit = known(glued[1])!;
    rest = rest.slice(glued[0].length);
  }
  rest = rest.trim();
  if (unit) {
    rest = rest.replace(/^(?:of|von)\s+/i, "");
  }
  if (rest === "") {
    return whole;
  }

  const comma = topLevelComma(rest);
  const ingredient: ParsedIngredient = { name: rest, amount: round(amount), unit };
  if (comma > 0 && comma < rest.length - 1) {
    ingredient.name = rest.slice(0, comma).trim();
    ingredient.info = rest.slice(comma + 1).trim();
  }
  return ingredient;
}
