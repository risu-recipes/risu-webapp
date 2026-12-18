import type { Label } from "@risu/shared/label";
import { sortLabels } from "./sortLabels";

/** The labels the recipe has, alphabetically; ids without a label are left out. */
export function labelsOfRecipe(recipe: { labelIds: string[] }, labels: Label[], locale?: string): Label[] {
  return sortLabels(labels.filter((label) => recipe.labelIds.includes(label.id)), locale);
}
