import type { z } from "zod";
import type { RecipeDraft } from "@/models/recipe";
import { recipeInputSchema } from "@risu/shared/recipe";
import { isBlankIngredient } from "./editorRecipe";

/** `key` is under `editor:problems` */
export interface RecipeProblem {
  /** e.g. `title` or `ingredientCategories.0.ingredients.1.name` */
  path: string;
  key: "titleRequired" | "tooLong" | "tooMany" | "ingredientNameRequired" | "stepTextRequired" | "invalid";
  /** Named in the message */
  field: string;
  /** For `tooLong` and `tooMany` */
  max?: number;
  /** 1-based over all groups, for `ingredientNameRequired` and `stepTextRequired` */
  position?: number;
  ingredientId?: string;
}

/**
 * Checks against the API's schema, so a problem shows here and not as a failed save. Ingredients without a name
 * and steps without a text are looked for in `draft`, so their positions match the form.
 */
export function validateRecipe(payload: RecipeDraft, draft: RecipeDraft = payload): RecipeProblem[] {
  const result = recipeInputSchema.safeParse(payload);
  return [...(result.success ? [] : schemaProblems(result.error.issues, payload)), ...namelessIngredients(draft), ...textlessSteps(draft)];
}

/** A step with only a picture may stay without a text */
function textlessSteps(recipe: RecipeDraft): RecipeProblem[] {
  let position = 0;
  return recipe.stepCategories.flatMap((group, groupIndex) =>
    group.steps.flatMap((step, index) => {
      position += 1;
      if (step.text.trim() || (step.timer === undefined && step.ingredientRefs.length === 0)) return [];
      return [{ path: `stepCategories.${groupIndex}.steps.${index}.text`, field: "stepCategories", key: "stepTextRequired" as const, position }];
    })
  );
}

function namelessIngredients(recipe: RecipeDraft): RecipeProblem[] {
  let position = 0;
  return recipe.ingredientCategories.flatMap((group, groupIndex) =>
    group.ingredients.flatMap((ingredient, index) => {
      position += 1;
      if (ingredient.name.trim() || isBlankIngredient(ingredient)) return [];
      const path = `ingredientCategories.${groupIndex}.ingredients.${index}.name`;
      return [{ path, field: "ingredientCategories", key: "ingredientNameRequired" as const, position, ingredientId: ingredient.id }];
    })
  );
}

/** The id of the ingredient a path like `ingredientCategories.0.ingredients.1.name` leads to */
function ingredientIdAt(payload: RecipeDraft, [field, group, list, index]: PropertyKey[]): string | undefined {
  if (field !== "ingredientCategories" || list !== "ingredients") return undefined;
  return payload.ingredientCategories[Number(group)]?.ingredients[Number(index)]?.id;
}

function schemaProblems(issues: z.ZodError["issues"], payload: RecipeDraft): RecipeProblem[] {
  return issues.map((issue) => {
    const path = issue.path.join(".");
    const field = String(issue.path[0] ?? "");
    const ingredientId = ingredientIdAt(payload, issue.path);
    const base = ingredientId === undefined ? { path, field } : { path, field, ingredientId };
    if (issue.code === "too_small" && path === "title") return { ...base, key: "titleRequired" as const };
    if (issue.code === "too_big") {
      const max = Number(issue.maximum);
      return { ...base, key: issue.origin === "array" ? ("tooMany" as const) : ("tooLong" as const), max };
    }
    return { ...base, key: "invalid" as const };
  });
}

export function titleProblem(problems: RecipeProblem[]): RecipeProblem | undefined {
  return problems.find((problem) => problem.path === "title");
}

export function ingredientProblems(problems: RecipeProblem[]): Map<string, RecipeProblem> {
  const byId = new Map<string, RecipeProblem>();
  for (const problem of problems) {
    if (problem.ingredientId !== undefined && !byId.has(problem.ingredientId)) byId.set(problem.ingredientId, problem);
  }
  return byId;
}
