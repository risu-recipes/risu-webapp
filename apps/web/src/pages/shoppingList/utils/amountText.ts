import type { ShoppingRecipeGroup } from "@risu/shared/shopping";
import type { MergedAmount } from "@risu/shared/shoppingMerge";
import type { MeasureUnitId, UnitId, UnitSystem } from "@risu/shared/units";
import { isMeasureUnit } from "@risu/shared/units";
import { i18n } from "@/i18n/i18n";
import { formatNumber } from "@/utils/numberUtils";
import { multiplierToServings, scalingOf } from "@/utils/recipeUtils/ingredientAmount";
import { formatConverted, formatQuantity } from "@/utils/units/formatQuantity";

export interface AmountRow {
  amount: number | null;
  unit: string;
  manual: boolean;
  /** Already converted (merged lines); `unit` is then a unit id */
  converted?: boolean;
  /** Scaled to other servings, so the unit is picked by size */
  adjusted?: boolean;
}

/**
 * The amount of a line as shown: in the user's unit system, "to taste" for a recipe ingredient without
 * one, nothing for a manual item without one. Manual items stay as typed.
 */
export function amountText({ amount, unit, manual, converted = false, adjusted = false }: AmountRow, system: UnitSystem): string {
  if (!amount) return manual ? "" : i18n.t("toTaste");
  if (converted && isMeasureUnit(unit as UnitId)) return formatConverted({ amount, unit: unit as MeasureUnitId });
  return formatQuantity(amount, unit, manual ? "original" : system, adjusted && !manual);
}

/** The amounts of a merged line or checked row: the one that adds up, then those in units that do not ("2 + 200 g") */
export function lineAmountText(line: AmountRow & { more: MergedAmount[] }, system: UnitSystem): string {
  return [amountText(line, system), ...line.more.map((more) => amountText({ ...more, manual: line.manual }, system))].filter(Boolean).join(" + ");
}

/** What a recipe on the list is shopped for: "4 servings", "12 cookies", or "×2" for one that does not say what it makes */
export function groupServingsText({ amountsTo, amountMultiplier }: Pick<ShoppingRecipeGroup, "amountsTo" | "amountMultiplier">): string {
  const { base, isFactor } = scalingOf(amountsTo);
  const servings = formatNumber(multiplierToServings(amountMultiplier, base));
  return isFactor ? `×${servings}` : `${servings} ${amountsTo.unit}`.trim();
}
