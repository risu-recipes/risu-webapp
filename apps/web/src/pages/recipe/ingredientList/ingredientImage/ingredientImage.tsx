import type { LinkedFood } from "@risu/shared/recipe";
import type { FC } from "react";
import type { Ingredient } from "../../../../models/recipe";
import { FoodAvatar } from "../../../../components/foodAvatar/foodAvatar";
import { ingredientImageOf } from "../../../../utils/foods/getIngredientImage";

interface IngredientImageProps {
  ingredient: Ingredient;
  /** The food the ingredient is linked to: its picture comes first, and its aisle's icon stands in when there is none */
  food?: Pick<LinkedFood, "image" | "aisle">;
}

export const IngredientImage: FC<IngredientImageProps> = ({ ingredient, food }) => (
  <FoodAvatar src={ingredientImageOf(ingredient.name, food)} aisle={food?.aisle} alt={ingredient.name} />
);
