import type { ManualItemInput } from "../../../api/shoppingList";
import { parseUnit } from "@risu/shared/units";

const maxAmount = 1_000_000;

/**
 * An item typed into the input: "Milk", "2 eggs", "2 l milk" or "500g flour". A leading number is the
 * amount; the word after it, or glued to it, is the unit only when it is one we know, so "2 eggs" is
 * two of "eggs" and "3er Pack" stays as typed.
 */
export function parseManualItem(text: string): ManualItemInput | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  const glued = /^(\d+(?:[.,]\d+)?)([^\d\s.,]\S*)\s+(\S.*)$/.exec(trimmed);
  if (glued && parseUnit(glued[2])) {
    const amount = parseAmount(glued[1]);
    if (amount !== null) return { name: glued[3], amount, unit: glued[2] };
  }
  const match = /^(\d+(?:[.,]\d+)?)\s+(\S.*)$/.exec(trimmed);
  const amount = match ? parseAmount(match[1]) : null;
  if (!match || amount === null) return { name: trimmed, amount: null, unit: "" };
  const [first, ...rest] = match[2].split(/\s+/);
  if (rest.length > 0 && parseUnit(first)) return { name: rest.join(" "), amount, unit: first };
  return { name: match[2], amount, unit: "" };
}

/** The amount, or null when it is zero or out of range */
function parseAmount(text: string): number | null {
  const amount = Number(text.replace(",", "."));
  return amount > 0 && amount <= maxAmount ? amount : null;
}
