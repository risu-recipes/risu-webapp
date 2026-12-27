import type { LinkedFood } from "@risu/shared/recipe";
import type { FC } from "react";
import type { Ingredient } from "@/models/recipe";
import { FoodAvatar } from "@/components/recipe/foodAvatar/foodAvatar";
import { getIngredientImage } from "@/utils/foods/getIngredientImage";

interface IngredientImageProps {
  ingredient: Ingredient;
  /** The food's picture, else its aisle's icon; without a food only the neutral icon */
  food?: Pick<LinkedFood, "image" | "aisle">;
}

export const IngredientImage: FC<IngredientImageProps> = ({ ingredient, food }) => (
  <FoodAvatar src={food?.image ? getIngredientImage(food.image) : null} aisle={food?.aisle} alt={ingredient.name} />
);
