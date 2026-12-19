import type { FC } from "react";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { useCategories } from "../../../hooks/useCategories";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";

interface EntryPhotoProps {
  recipe: { id: string; title: string; hasCover: boolean; imageVersion: number; categoryIds: string[] };
  className: string;
}

/** The cover of a planned recipe, or the icon of its category: the plan only knows category ids, so they are resolved here. */
export const EntryPhoto: FC<EntryPhotoProps> = ({ recipe, className }) => {
  const categories = useCategories();
  return <RecipePhoto recipe={recipe} categories={withCategories(categories)(recipe).categories} className={className} />;
};
