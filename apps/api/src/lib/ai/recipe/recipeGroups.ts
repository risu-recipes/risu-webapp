import type { Ingredient, Step } from "@risu/shared/recipe";
import type { ImportedRecipeJson } from "../../imports/parsing/toRecipeJson";
import type { AiRecipe } from "./aiRecipe";
import { recipeLimits } from "@risu/shared/recipe";
import { clip, orStored, positive } from "./values";

/** The parts before a change, by the ids the AI knows them by. They keep what the AI does not see */
export interface PartsBefore {
  ingredients: Map<string, Ingredient>;
  steps: Map<string, Step>;
}

export type ReadableGroups = Pick<AiRecipe, "ingredientGroups"> & {
  /** Steps have an `id` only in a change */
  stepGroups: { name: string; steps: { id?: string; text: string; ingredientIds: string[] }[] }[];
};

type Groups = Pick<ImportedRecipeJson, "ingredientCategories" | "stepCategories">;

/** A timer set for the old text would contradict another time in the new one */
const numbersIn = (text: string) => (text.match(/\d+/g) ?? []).join(" ");

export function groupsOf(recipe: ReadableGroups, before?: PartsBefore): Groups {
  /** Ours by the AI's */
  const ingredientIds = new Map<string, string>();
  const stepIds = new Set<string>();
  /** In a recipe that exists, a number could be taken */
  const newId = (kind: string, number: number) => (before ? crypto.randomUUID() : `${kind}-${number}`);

  const ingredientOf = (ingredient: AiRecipe["ingredientGroups"][number]["ingredients"][number]) => {
    // The AI may use an id twice; the first one counts
    const isRepeated = ingredientIds.has(ingredient.id);
    const old = isRepeated ? undefined : before?.ingredients.get(ingredient.id);
    const id = old?.id ?? newId("ing", ingredientIds.size + 1);
    ingredientIds.set(isRepeated ? `${ingredient.id}#${id}` : ingredient.id, id);
    const name = orStored(clip(ingredient.name, recipeLimits.ingredientName), old?.name);
    const info = orStored(clip(ingredient.note, recipeLimits.ingredientInfo), old?.info);
    return {
      id,
      name,
      amount: positive(ingredient.amount),
      unit: orStored(clip(ingredient.unit, recipeLimits.unit), old?.unit),
      ...(ingredient.scales ? {} : { scales: false }),
      ...(info ? { info } : {}),
      ...(old?.food !== undefined && old.name === name ? { food: old.food } : {}),
    };
  };

  const stepOf = (step: ReadableGroups["stepGroups"][number]["steps"][number]) => {
    const found = before?.steps.get(step.id ?? "");
    const old = found && !stepIds.has(found.id) ? found : undefined;
    const id = old?.id ?? newId("step", stepIds.size + 1);
    stepIds.add(id);
    const text = orStored(clip(step.text, recipeLimits.stepText), old?.text);
    return {
      id,
      text,
      ingredientRefs: [...new Set(step.ingredientIds.flatMap((ingredientId) => ingredientIds.get(ingredientId) ?? []))].slice(0, recipeLimits.ingredientsPerStep),
      ...(old?.timer !== undefined && numbersIn(old.text) === numbersIn(text) ? { timer: old.timer } : {}),
    };
  };

  // An old step without a text has a picture or a timer
  const hasContent = ({ id, text }: { id?: string; text: string }) => text.trim() !== "" || before?.steps.get(id ?? "")?.text.trim() === "";

  const ingredientCategories = recipe.ingredientGroups.slice(0, recipeLimits.groups).map((group) => ({
    name: clip(group.name, recipeLimits.groupName),
    ingredients: group.ingredients.filter(({ name }) => name.trim() !== "").slice(0, recipeLimits.ingredientsPerGroup).map(ingredientOf),
  }));
  const stepCategories = recipe.stepGroups.slice(0, recipeLimits.groups).map((group) => ({
    name: clip(group.name, recipeLimits.groupName),
    steps: group.steps.filter(hasContent).slice(0, recipeLimits.stepsPerGroup).map(stepOf),
  }));
  return {
    ingredientCategories: ingredientCategories.filter(({ ingredients }) => ingredients.length > 0),
    stepCategories: stepCategories.filter(({ steps }) => steps.length > 0),
  };
}
