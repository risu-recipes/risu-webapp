import type { IngredientCategory, Step, StepCategory } from "../../models/recipe";
import { generateId } from "../idUtils";

interface WithIngredientsAndSteps {
  ingredientCategories?: IngredientCategory[];
  /** Steps may come without an id (older backups, imports); they get one */
  stepCategories?: (Omit<StepCategory, "steps"> & { steps: (Omit<Step, "id"> & { id?: string })[] })[];
}

/** The id if it is set and not taken yet, else a new one; the id counts as taken afterwards */
function uniqueId(id: string | undefined, taken: Set<string>): string {
  const result = id && !taken.has(id) ? id : generateId();
  taken.add(result);
  return result;
}

/**
 * Makes ingredient links reliable: gives every ingredient an id of its own
 * (a copied one gets a new id; links stay on the first), turns position refs
 * like "$.3" (4th ingredient overall) into ids, and drops refs that point at
 * no ingredient. Steps get unique ids too (a step picture hangs on its id).
 */
export function normalizeIngredientRefs<T extends WithIngredientsAndSteps>(
  recipe: T
): T {
  const taken = new Set<string>();
  const ingredientCategories = (recipe.ingredientCategories ?? []).map(
    (category) => ({
      ...category,
      ingredients: (category.ingredients ?? []).map((ingredient) => ({
        ...ingredient,
        id: uniqueId(ingredient.id, taken),
      })),
    })
  );
  const ingredients = ingredientCategories.flatMap((c) => c.ingredients);
  const ids = new Set(ingredients.map((ingredient) => ingredient.id));

  const resolve = (ref: string): string | undefined => {
    const position = /^\$\.(\d+)$/.exec(ref);
    if (position) return ingredients[Number(position[1])]?.id;
    return ids.has(ref) ? ref : undefined;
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
