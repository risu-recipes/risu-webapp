import type { FC } from "react";
import { mainMealShare } from "@risu/shared/nutrition/meals";
import { useTranslation } from "react-i18next";
import { useCategoryList } from "@/hooks/useCategories";
import { formatPercent } from "@/utils/numberUtils";
import { categoryVisualOf } from "@/utils/recipeUtils/categoryVisual";
import { NutritionRow } from "./nutritionRow";
import { shareRows } from "./shareRows";

/** Categories with a share, then the main meal row, which stays if none or loading failed */
export const MealSharesTable: FC = () => {
  const { t } = useTranslation("recipe");
  const { categories, isLoading } = useCategoryList();
  if (isLoading) return null;
  const rows = shareRows(categories);
  return (
    <ul className="nutrition-rows" aria-label={t("nutrition.sheet.servingsShares")}>
      {rows.map((category) => {
        const visual = categoryVisualOf(category);
        return (
          <NutritionRow
            key={category.id}
            label={(
              <span className="category-pill" data-tint={category.tint ?? "neutral"}>
                <visual.icon aria-hidden />
                <bdi className="truncate">{category.name}</bdi>
              </span>
            )}
            value={formatPercent(category.mealShare)}
          />
        );
      })}
      <NutritionRow label={t("nutrition.sheet.servingsMain")} value={formatPercent(mainMealShare)} />
    </ul>
  );
};
