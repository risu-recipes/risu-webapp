import type { ComponentProps, FC } from "react";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { useCategories } from "@/hooks/useCategories";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

interface EntryPhotoProps {
  recipe: ComponentProps<typeof RecipePhoto>["recipe"] & {
    categoryIds: string[];
    /** Set for a copy in the plan */
    coverThumbUrl: string | null;
  };
  className: string;
}

/** The plan only knows category ids, so they are resolved here */
export const EntryPhoto: FC<EntryPhotoProps> = ({ recipe, className }) => {
  const categories = useCategories();
  return <RecipePhoto recipe={recipe} src={recipe.coverThumbUrl ?? undefined} categories={withCategories(categories)(recipe).categories} className={className} />;
};
