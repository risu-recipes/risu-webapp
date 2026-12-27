import type { RecipeRow } from "../../db/schema";
import { itemIdPattern } from "@risu/shared/recipe";
import { isObject } from "../json";

/**
 * Steps sent without an id keep the id at the same place (else their pictures go). Runs on the raw body, before
 * the schema.
 */
export function keepStepIds(body: unknown, current: Pick<RecipeRow, "stepCategories">): unknown {
  if (!isObject(body) || !Array.isArray(body.stepCategories)) {
    return body;
  }
  return { ...body, stepCategories: withIds(body.stepCategories, current.stepCategories) };
}

function withIds(stepCategories: unknown[], current: RecipeRow["stepCategories"]): unknown[] {
  const before = current.flatMap((group) => group.steps.map((step) => step.id));
  const sent = new Set(stepCategories.flatMap((group) => (isObject(group) && Array.isArray(group.steps) ? group.steps : [])).flatMap((step) => (isObject(step) && typeof step.id === "string" ? [step.id] : [])));
  let position = 0;
  return stepCategories.map((group) => {
    if (!isObject(group) || !Array.isArray(group.steps)) {
      return group;
    }
    return {
      ...group,
      steps: group.steps.map((step) => {
        const old = before[position++];
        // An id from before ids were checked would make the recipe invalid; that step gets a new one
        if (!isObject(step) || step.id !== undefined || old === undefined || sent.has(old) || !itemIdPattern.test(old)) {
          return step;
        }
        sent.add(old);
        return { ...step, id: old };
      }),
    };
  });
}
