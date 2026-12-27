import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "@/contexts/recipePageContext";
import { useUnitSystem } from "@/hooks/useUnitSystem";
import { formatIngredientAmount } from "@/utils/recipeUtils/ingredientAmount";
import { ingredientGroupKey } from "@/utils/recipeUtils/ingredientGroupKey";

/** Amounts scaled to the servings chosen on the page */
export const PrintIngredients: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe, progress } = useRecipePage();
  const unitSystem = useUnitSystem();

  return (
    <section className="print-ingredients">
      <h2 className="print-heading">{t("sections.ingredients")}</h2>
      <div className="print-groups">
        {recipe.ingredientCategories.map((category) => (
          <div key={ingredientGroupKey(category)} className="print-group">
            {category.name && <div className="print-label print-group-label">{category.name}</div>}
            {category.ingredients.map((ingredient) => (
              <div key={ingredient.id} className="print-ingredient">
                <b>{ingredient.amount ? formatIngredientAmount(ingredient, progress.amountMultiplier, unitSystem) : ""}</b>
                <div>
                  {ingredient.name}
                  {ingredient.info && <span> {ingredient.info}</span>}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
};
