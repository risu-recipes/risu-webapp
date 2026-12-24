import type { FC } from "react";
import type { Ingredient } from "../../../models/recipe";
import { Chip } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { useUnitSystem } from "../../../hooks/useUnitSystem";
import { formatIngredientAmount } from "../../../utils/recipeUtils/ingredientAmount";
import { useHaveCheck } from "../have/haveContext";
import { HaveMarker } from "../have/haveMarker";
import { IngredientImage } from "./ingredientImage/ingredientImage";

interface IngredientListProps {
  ingredients: Ingredient[];
  title?: string;
}

export const IngredientList: FC<IngredientListProps> = ({
  ingredients,
  title,
}) => {
  const { recipe, progress } = useRecipePage();
  const { amountMultiplier } = progress;
  const unitSystem = useUnitSystem();
  const { t } = useTranslation("recipe");
  // Opened from "What can I cook?": a marker for what you have, what is always at home and what is missing
  const check = useHaveCheck();

  return (
    <div className="flex flex-col">
      {title && <h3 className="section-label mb-1">{title}</h3>}
      {ingredients.map((ingredient) => {
        const status = check?.statuses.get(ingredient.id) ?? "neutral";
        return (
          <div key={ingredient.id} className="list-row" data-have={check ? status : undefined}>
            {status === "neutral"
              ? <IngredientImage ingredient={ingredient} food={recipe.ingredientFoods[ingredient.id]} />
              : <HaveMarker status={status} />}
            <span className="flex-1">
              {ingredient.name}
              {ingredient.info && (
                <span className="hint"> · {ingredient.info}</span>
              )}
            </span>
            {/* The marker already says it to a screen reader */}
            {status === "missing" && <Chip size="sm" variant="soft" color="warning" className="have-missing-chip" aria-hidden>{t("have.statusMissing")}</Chip>}
            <span className="font-bold">
              {formatIngredientAmount(ingredient, amountMultiplier, unitSystem)}
            </span>
          </div>
        );
      })}
    </div>
  );
};
