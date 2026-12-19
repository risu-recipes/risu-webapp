import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { RecipeCategory } from "../../../models/recipe";
import { Library } from "lucide-react";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { withCategories } from "../../../utils/recipeUtils/recipeCategories";

interface CollectionMosaicProps {
  recipes: RecipeSummary[];
  categories: RecipeCategory[];
}

/** The first recipes of a collection as a picture: a single tile for one recipe, four for more. */
export const CollectionMosaic: FC<CollectionMosaicProps> = ({ recipes, categories }) => {
  if (recipes.length === 0) {
    return (
      <div aria-hidden className="photo aspect-5/2 w-full rounded-card">
        <Library className="size-10" strokeWidth={1.5} />
      </div>
    );
  }
  const tiles = recipes.length < 4 ? recipes.slice(0, 1) : recipes.slice(0, 4);
  const addCategories = withCategories(categories);
  return (
    <div className={`grid aspect-5/2 w-full gap-0.5 overflow-hidden rounded-card ${tiles.length === 1 ? "" : "grid-cols-2 grid-rows-2"}`}>
      {tiles.map((recipe) => (
        <RecipePhoto key={recipe.id} recipe={recipe} categories={addCategories(recipe).categories} className="size-full" />
      ))}
    </div>
  );
};
