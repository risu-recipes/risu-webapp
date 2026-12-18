import type { FC } from "react";
import type { Ingredient } from "../../../../models/recipe";
import { Avatar } from "@heroui/react";
import { Shapes } from "lucide-react";
import { getIngredientImage } from "../utils/getIngredientImage";

interface IngredientImageProps {
  ingredient: Ingredient;
}

export const IngredientImage: FC<IngredientImageProps> = ({ ingredient }) => (
  <Avatar size="sm">
    <Avatar.Image
      src={getIngredientImage(ingredient)}
      alt={ingredient.name}
      className="object-contain"
    />
    <Avatar.Fallback>
      <Shapes aria-hidden />
    </Avatar.Fallback>
  </Avatar>
);
