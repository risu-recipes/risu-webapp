import type { ConvertedQuantity, UnitId, UnitSystem } from "@risu/shared/units";
import { convertQuantity, formatFraction, MEASURE_UNITS, parseUnit } from "@risu/shared/units";
import { i18n } from "@/i18n/i18n";
import { formatNumber } from "../numberUtils";

export function unitLabel(unit: UnitId, amount: number): string {
  // "½ cup" and "1 cup", but "1 ½ cups"
  return i18n.t(`units:${unit}`, { count: amount > 1 ? 2 : 1 });
}

/** A tiny amount keeps its first digit: "0.004 g", not "0 g" */
const formatAmount = (amount: number): string => formatNumber(amount, amount > 0 && amount < 0.005 ? Math.min(Math.ceil(-Math.log10(amount)), 20) : 2);

export function formatConverted({ amount, unit }: ConvertedQuantity): string {
  const number = MEASURE_UNITS[unit].system === "metric" ? formatNumber(amount) : formatFraction(amount, formatNumber);
  return `${number} ${unitLabel(unit, amount)}`;
}

/** Unconverted units are translated if known, else kept; `adjusted` picks the unit that fits the size */
export function formatQuantity(amount: number, unit: string, system: UnitSystem, adjusted = false): string {
  const converted = convertQuantity(amount, unit, system, { adjusted });
  if (converted) return formatConverted(converted);
  const known = parseUnit(unit);
  return known ? `${formatAmount(amount)} ${unitLabel(known, amount)}` : `${formatAmount(amount)} ${unit}`.trim();
}
