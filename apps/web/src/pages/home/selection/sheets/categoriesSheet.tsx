import type { FC } from "react";
import type { TickSheetProps } from "../tickSheet/tickSheet";
import type { RecipeOverview } from "@/models/recipe";
import { useCategories } from "@/hooks/useCategories";
import { categoryVisualOf } from "@/utils/recipeUtils/categoryVisual";
import { idsOf } from "../selectionParts";
import { TickSheet } from "../tickSheet/tickSheet";

type CategoriesSheetProps = Pick<TickSheetProps, "isPending" | "onApply" | "onCancel"> & { recipes: RecipeOverview[] };

/** The categories of the viewer's own recipes among the selected ones */
export const CategoriesSheet: FC<CategoriesSheetProps> = ({ recipes, ...sheet }) => {
  const options = useCategories().map((category) => {
    const visual = categoryVisualOf(category);
    return {
      id: category.id,
      name: category.name,
      icon: <span className="tick-icon" data-tint={visual.tint ?? "neutral"} aria-hidden><visual.icon /></span>,
      holders: idsOf(recipes.filter((recipe) => recipe.categoryIds.includes(category.id))),
    };
  });
  return <TickSheet options={options} recipeIds={idsOf(recipes)} {...sheet} />;
};
