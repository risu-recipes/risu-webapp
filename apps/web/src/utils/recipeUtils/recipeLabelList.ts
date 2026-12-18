import type { Label } from "@risu/shared/label";

/** The labels the recipe has, in the order the admin set; ids without a label are left out. */
export function labelsOfRecipe(recipe: { labelIds: string[] }, labels: Label[]): Label[] {
  return labels.filter((label) => recipe.labelIds.includes(label.id));
}
