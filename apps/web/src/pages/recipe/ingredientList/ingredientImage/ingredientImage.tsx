import type { LinkedFood } from "@risu/shared/recipe";
import type { FC } from "react";
import type { Ingredient } from "@/models/recipe";
import { FoodAvatar } from "@/components/recipe/foodAvatar/foodAvatar";
import { getIngredientImage } from "@/utils/foods/getIngredientImage";

interface IngredientImageProps {
  ingredient: Ingredient;
  /** The food the ingredient is linked to: its picture, or its aisle's icon while there is none. Without a food there is only the neutral icon */
  food?: Pick<LinkedFood, "image" | "aisle">;
}

export const IngredientImage: FC<IngredientImageProps> = ({ ingredient, food }) => (
  <FoodAvatar src={food?.image ? getIngredientImage(food.image) : null} aisle={food?.aisle} alt={ingredient.name} />
);
