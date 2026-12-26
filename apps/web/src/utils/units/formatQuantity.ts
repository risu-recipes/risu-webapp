import type { ConvertedQuantity, UnitId, UnitSystem } from "@risu/shared/units";
import { convertQuantity, formatFraction, MEASURE_UNITS, parseUnit } from "@risu/shared/units";
import { i18n } from "@/i18n/i18n";
import { formatNumber } from "../numberUtils";

/** The unit's name in the app language, e.g. "cup" or "cups" in English. */
export function unitLabel(unit: UnitId, amount: number): string {
  // "½ cup" and "1 cup", but "1 ½ cups"
  return i18n.t(`units:${unit}`, { count: amount > 1 ? 2 : 1 });
}

/** Two decimals, as for every number, but a tiny amount keeps its first digit: "0.004 g", not "0 g" */
const formatAmount = (amount: number): string => formatNumber(amount, amount > 0 && amount < 0.005 ? Math.min(Math.ceil(-Math.log10(amount)), 20) : 2);

/** Display text of a converted amount, e.g. "1.5 kg" or "1 ½ cups". */
export function formatConverted({ amount, unit }: ConvertedQuantity): string {
  const number = MEASURE_UNITS[unit].system === "metric" ? formatNumber(amount) : formatFraction(amount, formatNumber);
  return `${number} ${unitLabel(unit, amount)}`;
}

/**
 * Display text of an amount in `system`, e.g. "200 g" or "1 ½ cups". Amounts that are not converted keep
 * their unit, named in the app language when the app knows it ("2 tbsp" reads "2 EL" in German) and as
 * written otherwise; `adjusted` ones (scaled, added up) get the unit that fits their size.
 */
export function formatQuantity(amount: number, unit: string, system: UnitSystem, adjusted = false): string {
  const converted = convertQuantity(amount, unit, system, { adjusted });
  if (converted) return formatConverted(converted);
  const known = parseUnit(unit);
  return known ? `${formatAmount(amount)} ${unitLabel(known, amount)}` : `${formatAmount(amount)} ${unit}`.trim();
}
