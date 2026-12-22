import type { FC } from "react";
import type { Ingredient } from "../../../models/recipe";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { useUnitSystem } from "../../../hooks/useUnitSystem";
import { formatIngredientAmount } from "../../../utils/recipeUtils/ingredientAmount";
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

  return (
    <div className="flex flex-col">
      {title && <h3 className="section-label mb-1">{title}</h3>}
      {ingredients.map((ingredient) => (
        <div key={ingredient.id} className="list-row">
          <IngredientImage ingredient={ingredient} food={recipe.ingredientFoods[ingredient.id]} />
          <span className="flex-1">
            {ingredient.name}
            {ingredient.info && (
              <span className="hint"> · {ingredient.info}</span>
            )}
          </span>
          <span className="font-bold">
            {formatIngredientAmount(ingredient, amountMultiplier, unitSystem)}
          </span>
        </div>
      ))}
    </div>
  );
};
