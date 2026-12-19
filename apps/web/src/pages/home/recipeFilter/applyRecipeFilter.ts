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

    // A recipe without times or difficulty (0) is unknown, not quick or easy, like its card shows it
    const totalTime = getTotalTime(recipe);
    const matchesTime =
      filter.time === "any" ||
      (totalTime > 0 && totalTime < Number(filter.time) * 60);

    const matchesDifficulty =
      filter.difficulty === "any" ||
      (recipe.difficulty > 0 && difficultyLevel(recipe.difficulty) === filter.difficulty);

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
