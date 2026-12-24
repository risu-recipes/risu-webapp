import type { z } from "zod";
import type { RecipeDraft } from "../../../models/recipe";
import { recipeInputSchema } from "@risu/shared/recipe";
import { isBlankIngredient } from "./editorRecipe";

/** What is wrong with the recipe, as a translation key under `editor:problems` for the component to show. */
export interface RecipeProblem {
  /** Where, e.g. `title` or `ingredientCategories.0.ingredients.1.name` */
  path: string;
  key: "titleRequired" | "tooLong" | "tooMany" | "ingredientNameRequired" | "stepTextRequired" | "invalid";
  /** The recipe field it is in, named in the message */
  field: string;
  /** The limit for `tooLong` and `tooMany` */
  max?: number;
  /** The place in the whole list, from 1, for `ingredientNameRequired` and `stepTextRequired` */
  position?: number;
  /** The ingredient it is about, so its row can show it */
  ingredientId?: string;
}

/**
 * Checks the save payload against the schema the API uses, so a problem shows here and not as a failed
 * save. The API takes an ingredient without a name and a step without a text, but one with an amount, unit or
 * description, or with a timer or linked ingredients, is a row the user forgot to finish; it is looked for in
 * `draft`, the form, so its place matches what is shown.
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

/** The first problem of the recipe's title, for the field itself. */
export function titleProblem(problems: RecipeProblem[]): RecipeProblem | undefined {
  return problems.find((problem) => problem.path === "title");
}

/** The first problem of every ingredient that has one, by the ingredient's id */
export function ingredientProblems(problems: RecipeProblem[]): Map<string, RecipeProblem> {
  const byId = new Map<string, RecipeProblem>();
  for (const problem of problems) {
    if (problem.ingredientId !== undefined && !byId.has(problem.ingredientId)) byId.set(problem.ingredientId, problem);
  }
  return byId;
}
