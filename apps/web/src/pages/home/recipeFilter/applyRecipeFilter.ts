import type { RecipeOverview } from "../../../models/recipe";
import type { RecipeFilterData } from "./recipeFilterUrlUtils";
import { getTotalTime } from "../../../utils/recipeUtils/recipeHelpers";
import { difficultyLevel } from "../../../utils/recipeUtils/recipeLabels";

export function applyRecipeFilter(
  recipes: RecipeOverview[],
  filter: RecipeFilterData,
  viewerId?: string
): RecipeOverview[] {
  const searchLower = filter.search.toLowerCase();
  return recipes.filter((recipe) => {
    const matchesSearch =
      filter.search === "" ||
      recipe.title.toLowerCase().includes(searchLower) ||
      recipe.description.toLowerCase().includes(searchLower);

    const matchesCategories = filter.categories.every((categoryId) =>
      recipe.categoryIds.includes(categoryId)
    );

    const matchesLabels =
      filter.labels.length === 0 ||
      filter.labels.some((labelId) => recipe.labelIds.includes(labelId));

    const matchesSource =
      filter.source === "any" ||
      (filter.source === "mine" ? recipe.owner.id === viewerId : recipe.saved);

    const matchesVisibility =
      filter.visibility === "any" || recipe.visibility === filter.visibility;

    const matchesTime =
      filter.time === "any" ||
      getTotalTime(recipe) < Number(filter.time) * 60;

    const matchesDifficulty =
      filter.difficulty === "any" ||
      difficultyLevel(recipe.difficulty) === filter.difficulty;

    return (
      matchesSearch &&
      matchesCategories &&
      matchesLabels &&
      matchesSource &&
      matchesVisibility &&
      matchesTime &&
      matchesDifficulty
    );
  });
}
