import type { RecipeRow } from "../../db/schema";
import { itemIdPattern } from "@risu/shared/recipe";

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * A client that rewrites the steps without their ids (a script, an AI shortening the steps) would otherwise get new
 * ids for all of them, and every step picture would go. A step sent without an id takes the id of the step that was
 * at the same place before, unless that id is sent with another step. Works on the body as sent, before the schema
 * fills in new ids; anything that is not a list of step groups is passed on for the schema to judge.
 */
export function keepStepIds(body: unknown, current: Pick<RecipeRow, "stepCategories">): unknown {
  if (!isRecord(body) || !Array.isArray(body.stepCategories)) {
    return body;
  }
  return { ...body, stepCategories: withIds(body.stepCategories, current.stepCategories) };
}

function withIds(stepCategories: unknown[], current: RecipeRow["stepCategories"]): unknown[] {
  const before = current.flatMap((group) => group.steps.map((step) => step.id));
  const sent = new Set(stepCategories.flatMap((group) => (isRecord(group) && Array.isArray(group.steps) ? group.steps : [])).flatMap((step) => (isRecord(step) && typeof step.id === "string" ? [step.id] : [])));
  let position = 0;
  return stepCategories.map((group) => {
    if (!isRecord(group) || !Array.isArray(group.steps)) {
      return group;
    }
    return {
      ...group,
      steps: group.steps.map((step) => {
        const old = before[position++];
        // An id from before ids were checked would make the recipe invalid; that step gets a new one
        if (!isRecord(step) || step.id !== undefined || old === undefined || sent.has(old) || !itemIdPattern.test(old)) {
          return step;
        }
        sent.add(old);
        return { ...step, id: old };
      }),
    };
  });
}
