import type { FC } from "react";
import type { NutritionComparison } from "../../utils/nutrition/cardModel";
import { Trans, useTranslation } from "react-i18next";
import { formatPercent, formatWhole } from "../../utils/numberUtils";
import { suggestionText } from "../../utils/nutrition/servingsText";

/** "Suggested: 1½ servings" as on the recipe's card, and what they come to for which meal: "Dinner: about 780 kcal, 33% of your day" */
export const SuggestedMeal: FC<{ comparison: NutritionComparison }> = ({ comparison: { suggestion, meal } }) => {
  const { t } = useTranslation("recipe");
  // A light dish has no number of servings to say the energy of
  if (suggestion?.kind !== "servings" || !meal) return null;
  const values = { kcal: formatWhole(suggestion.kcal), percent: formatPercent(suggestion.percent) };
  return (
    <div className="flex flex-col gap-0.5 text-sm wrap-anywhere">
      <p className="font-semibold">{suggestionText(t, suggestion)}</p>
      <p data-testid="suggested-meal">
        {meal.name === null ? t("nutrition.suggestionMain", values) : <Trans t={t} i18nKey="nutrition.suggestionMeal" values={values} components={{ name: <bdi>{meal.name}</bdi> }} />}
      </p>
    </div>
  );
};
