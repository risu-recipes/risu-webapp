import type { RecipeDraft } from "@/models/recipe";
import { isServingsUnit } from "@risu/shared/recipe";
import { i18n } from "@/i18n/i18n";
import { formatNumber } from "../numberUtils";

/** "4 servings" or "12 cookies"; undefined when unknown */
export function formatMakes({ amount, unit }: RecipeDraft["amountsTo"]): string | undefined {
  if (!(amount > 0)) return undefined;
  return isServingsUnit(unit) || !unit.trim() ? i18n.t("ai:preview.servings", { count: amount }) : `${formatNumber(amount)} ${unit}`;
}
