import type { BundleLookups, BundleRecipe } from "./bundle";
import type { ImportRun } from "./importRun";
import { categoryInputSchema } from "@risu/shared/category";
import { labelInputSchema } from "@risu/shared/label";
import { isAdmin } from "@risu/shared/user";
import { labelIconIds, tintIds } from "@risu/shared/visuals";
import { createCategory, listCategories } from "../../categories/categories";
import { createLabel, listLabels } from "../../labels/labels";

/** Case-insensitive; missing names are created with `create` (admins only), else counted in `missing` */
function resolveNames(existing: { id: string; name: string }[], wanted: Iterable<string>, create: ((name: string) => string | null) | null) {
  const ids = new Map(existing.map((entry) => [entry.name.trim().toLowerCase(), entry.id]));
  let created = 0;
  let missing = 0;
  for (const name of wanted) {
    const key = name.trim().toLowerCase();
    if (ids.has(key)) {
      continue;
    }
    const id = create?.(name) ?? null;
    if (id) {
      ids.set(key, id);
      created++;
    } else {
      // Remembered as unknown, so a second recipe with the name is not counted again
      ids.set(key, "");
      missing++;
    }
  }
  return { idOf: (name: string) => ids.get(name.trim().toLowerCase()) || undefined, created, missing };
}

export interface NameMatches extends Pick<BundleLookups, "categoryIdOf" | "labelIdOf"> {
  /** Tags never create categories */
  tagIdOf: (name: string) => string | undefined;
}

/** Includes the plan's rules when the plan is imported; an admin's import creates what is missing */
export function matchNames({ ctx, user, bundle, options, summary }: ImportRun, recipes: BundleRecipe[]): NameMatches {
  const rules = options.planning ? (bundle.mealPlan?.rules ?? []) : [];
  const createNewCategory = (name: string) => {
    const input = categoryInputSchema.safeParse({ name });
    return input.success ? createCategory(ctx, input.data).id : null;
  };
  const createNewLabel = (text: string) => {
    const input = labelInputSchema.safeParse({ text, color: tintIds[0], icon: labelIconIds[0] });
    return input.success ? createLabel(ctx, input.data).id : null;
  };
  const categoryNames = [...recipes.flatMap((recipe) => recipe.categories), ...rules.flatMap((rule) => rule.categoryNames)];
  const categories = resolveNames(listCategories(ctx.db), categoryNames, isAdmin(user) ? createNewCategory : null);
  const tags = resolveNames(listCategories(ctx.db), [], null);
  const labelTexts = [...recipes.flatMap((recipe) => recipe.labels), ...rules.flatMap((rule) => (rule.labelText ? [rule.labelText] : []))];
  const labels = resolveNames(listLabels(ctx.db).map((label) => ({ id: label.id, name: label.text })), labelTexts, isAdmin(user) ? createNewLabel : null);
  summary.imported.newCategories = categories.created;
  summary.skipped.categories = categories.missing;
  summary.skipped.labels = labels.missing;
  return { categoryIdOf: categories.idOf, tagIdOf: tags.idOf, labelIdOf: labels.idOf };
}
