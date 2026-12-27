import type { FC } from "react";
import type { RecipeCategory } from "@/models/recipe";
import { categoryVisualOf } from "@/utils/recipeUtils/categoryVisual";

export const CategoryBadge: FC<{ category: RecipeCategory }> = ({ category }) => {
  const visual = categoryVisualOf(category);
  return (
    <span className="meta-badge" data-tint={visual.tint}>
      <visual.icon aria-hidden />
      {category.name}
    </span>
  );
};
