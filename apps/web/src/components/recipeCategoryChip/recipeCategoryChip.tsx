import type { FC } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { Chip } from "@heroui/react";

interface RecipeCategoryChipProps {
  category: RecipeCategory;
}

export const RecipeCategoryChip: FC<RecipeCategoryChipProps> = ({
  category,
}) => <Chip variant="soft">{category.name}</Chip>;
