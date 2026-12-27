import type { IngredientCategory, Step, StepCategory } from "@/models/recipe";
import { itemIdPattern } from "@risu/shared/recipe";
import { generateId } from "../idUtils";

interface WithIngredientsAndSteps {
  ingredientCategories?: IngredientCategory[];
  /** Steps may come without an id (older backups, imports); they get one */
  stepCategories?: (Omit<StepCategory, "steps"> & { steps: (Omit<Step, "id"> & { id?: string })[] })[];
}

/** Invalid or taken ids are replaced; `renamed` keeps the first replacement so links follow */
function uniqueId(id: string | undefined, taken: Set<string>, renamed?: Map<string, string>): string {
  const valid = id !== undefined && itemIdPattern.test(id);
  const result = valid && !taken.has(id) ? id : generateId();
  if (id && !valid && !renamed?.has(id)) renamed?.set(id, result);
  taken.add(result);
  return result;
}

/**
 * Gives every ingredient and step a unique id (links stay on the first copy), turns position refs like "$.3"
 * (4th ingredient overall) into ids, and drops refs to no ingredient
 */
export function normalizeIngredientRefs<T extends WithIngredientsAndSteps>(
  recipe: T
): T {
  const taken = new Set<string>();
  const renamed = new Map<string, string>();
  const ingredientCategories = (recipe.ingredientCategories ?? []).map(
    (category) => ({
      ...category,
      ingredients: (category.ingredients ?? []).map((ingredient) => ({
        ...ingredient,
        id: uniqueId(ingredient.id, taken, renamed),
      })),
    })
  );
  const ingredients = ingredientCategories.flatMap((c) => c.ingredients);
  const ids = new Set(ingredients.map((ingredient) => ingredient.id));

  const resolve = (ref: string): string | undefined => {
    const position = /^\$\.(\d+)$/.exec(ref);
    if (position) return ingredients[Number(position[1])]?.id;
    return ids.has(ref) ? ref : renamed.get(ref);
  };

  const takenStepIds = new Set<string>();
  const stepCategories = (recipe.stepCategories ?? []).map((category) => ({
    ...category,
    steps: (category.steps ?? []).map((step) => ({
      ...step,
      id: uniqueId(step.id, takenStepIds),
      ingredientRefs: [
        ...new Set(
          (step.ingredientRefs ?? [])
            .map(resolve)
            .filter((id): id is string => id !== undefined)
        ),
      ],
    })),
  }));

  return { ...recipe, ingredientCategories, stepCategories };
}
