import type { FC } from "react";
import type { RecipeCategory } from "../../models/recipe";
import { categoryVisualOf } from "../../utils/recipeUtils/categoryVisual";

/** A category of a recipe: its icon in its colour, with its name, set like a label. */
export const CategoryBadge: FC<{ category: RecipeCategory }> = ({ category }) => {
  const visual = categoryVisualOf(category);
  return (
    <span className="meta-badge" data-tint={visual.tint}>
      <visual.icon aria-hidden />
      {category.name}
    </span>
  );
};
