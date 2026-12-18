import type { z } from "zod";
import type { RecipeDraft } from "../../../models/recipe";
import { recipeInputSchema } from "@risu/shared/recipe";
import { isBlankIngredient } from "./editorRecipe";

/** What is wrong with the recipe, as a translation key under `editor:problems` for the component to show. */
export interface RecipeProblem {
  /** Where, e.g. `title` or `ingredientCategories.0.ingredients.1.name` */
  path: string;
  key: "titleRequired" | "tooLong" | "tooMany" | "ingredientNameRequired" | "invalid";
  /** The recipe field it is in, named in the message */
  field: string;
  /** The limit for `tooLong` and `tooMany` */
  max?: number;
  /** The ingredient's place in the whole list, from 1, for `ingredientNameRequired` */
  position?: number;
}

/**
 * Checks the save payload against the schema the API uses, so a problem shows here and not as a failed
 * save. The API takes an ingredient without a name, but one with an amount, unit or description is a
 * row the user forgot to finish; it is looked for in `draft`, the form, so its place matches what is shown.
 */
export function validateRecipe(payload: RecipeDraft, draft: RecipeDraft = payload): RecipeProblem[] {
  const result = recipeInputSchema.safeParse(payload);
  return [...(result.success ? [] : schemaProblems(result.error.issues)), ...namelessIngredients(draft)];
}

function namelessIngredients(recipe: RecipeDraft): RecipeProblem[] {
  let position = 0;
  return recipe.ingredientCategories.flatMap((group, groupIndex) =>
    group.ingredients.flatMap((ingredient, index) => {
      position += 1;
      if (ingredient.name.trim() || isBlankIngredient(ingredient)) return [];
      const path = `ingredientCategories.${groupIndex}.ingredients.${index}.name`;
      return [{ path, field: "ingredientCategories", key: "ingredientNameRequired" as const, position }];
    })
  );
}

function schemaProblems(issues: z.ZodError["issues"]): RecipeProblem[] {
  return issues.map((issue) => {
    const path = issue.path.join(".");
    const field = String(issue.path[0] ?? "");
    const base = { path, field };
    if (issue.code === "too_small" && path === "title") return { ...base, key: "titleRequired" as const };
    if (issue.code === "too_big") {
      const max = Number(issue.maximum);
      return { ...base, key: issue.origin === "array" ? ("tooMany" as const) : ("tooLong" as const), max };
    }
    return { ...base, key: "invalid" as const };
  });
}

/** The first problem of the recipe's title, for the field itself. */
export function titleProblem(problems: RecipeProblem[]): RecipeProblem | undefined {
  return problems.find((problem) => problem.path === "title");
}
