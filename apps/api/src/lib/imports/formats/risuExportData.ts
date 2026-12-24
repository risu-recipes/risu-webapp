import type { BundleMealPlan, BundleShoppingItem, BundleShoppingList, ImportBundle, PictureSource } from "../bundle";
import type { RecipeDraft } from "../recipeDraft";
import { entrySourceTypes, ruleLabelScopes } from "@risu/shared/mealPlan";
import { z } from "zod";
import { emptyBundle, warn } from "../bundle";
import { addRecipe } from "../recipeDraft";

// The file is untrusted: every part is checked, and a part that does not fit is left out rather than failing all
const list = <T extends z.ZodType>(item: T) => z.array(z.unknown()).catch([]).transform((entries) => entries.flatMap((entry) => {
  const parsed = item.safeParse(entry);
  return parsed.success ? [parsed.data as z.output<T>] : [];
}));
const id = z.string().min(1).max(200);
const optionalText = z.string().nullish().catch(null);

const recipeSchema = z.looseObject({
  id,
  title: z.unknown(),
  rating: z.unknown().optional(),
  createdAt: z.unknown().optional(),
  categoryIds: z.array(z.string()).catch([]),
  coverFile: optionalText,
  stepPictureFiles: z.record(z.string(), z.string()).catch({}),
  coverUrl: optionalText,
  stepPictureUrls: z.record(z.string(), z.string()).catch({}),
});

const itemSchema = z.object({
  ingredientId: z.string().nullish().catch(null),
  name: z.string().max(200),
  amount: z.number().min(0).nullish().catch(null),
  unit: z.string().max(40).catch(""),
  scales: z.boolean().catch(true),
  checked: z.boolean().catch(false),
});

const planSchema = z.object({
  fillDays: z.number().int().min(0).max(30).catch(7),
  showPastDays: z.boolean().catch(false),
  useUpIngredients: z.boolean().catch(true),
  slots: list(z.object({ id, name: z.string().min(1).max(100), key: z.string().nullish().catch(null), position: z.number().int().catch(0) })),
  rules: list(z.object({
    name: z.string().min(1).max(100),
    slotIds: z.array(z.string()).catch([]),
    weekdays: z.array(z.number().int().min(1).max(7)).catch([]),
    categoryIds: z.array(z.string()).catch([]),
    labelId: z.string().nullish().catch(null),
    labelScope: z.enum(ruleLabelScopes).catch("household"),
    maxTotalMinutes: z.number().int().min(0).nullish().catch(null),
    maxDifficulty: z.number().int().min(0).max(5).nullish().catch(null),
    noRepeatDays: z.number().int().min(0).nullish().catch(null),
    notCookedDays: z.number().int().min(0).nullish().catch(null),
  })),
  entries: list(z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    slotId: id,
    title: z.string().max(200).catch(""),
    recipeId: z.string().nullish().catch(null),
    servings: z.number().min(0).nullish().catch(null),
    note: z.string().max(5000).catch(""),
    source: z.object({ type: z.enum(entrySourceTypes).catch("manual"), ruleName: z.string().nullish().catch(null) }).catch({ type: "manual", ruleName: null }),
  })),
});

const exportSchema = z.object({
  exportedAt: z.string().nullish().catch(null),
  profile: z.object({ displayName: z.string().nullish(), name: z.string().nullish(), username: z.string().nullish() }).nullish().catch(null),
  recipes: list(recipeSchema),
  categories: list(z.object({ id, name: z.string() })),
  labels: list(z.object({ id, text: z.string() })),
  labelAssignments: list(z.object({ recipeId: id, labelId: id })),
  cooked: list(z.object({ recipeId: id, cookedAt: z.string() })),
  saved: z.array(z.unknown()).catch([]),
  savedCollections: z.array(z.unknown()).catch([]),
  ratings: z.array(z.unknown()).catch([]),
  collections: list(z.object({ name: z.string().min(1).max(100), description: z.string().max(1000).catch(""), recipeIds: z.array(z.string()).catch([]), coverFile: optionalText })),
  shoppingList: z.object({
    recipes: list(z.object({ recipeId: z.string().nullish().catch(null), recipeTitle: z.string().max(200), amountMultiplier: z.number().positive().catch(1), amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(40) }).catch({ amount: 0, unit: "" }), partial: z.boolean().catch(false), items: list(itemSchema) })),
    manual: list(itemSchema),
  }).nullish().catch(null),
  mealPlan: planSchema.nullish().catch(null),
});

type ExportData = z.output<typeof exportSchema>;

/** The format version of a parsed `export.json` (or the old JSON export); undefined when it is not a Risu export */
export function exportVersionOf(value: unknown): number | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  return typeof record.formatVersion === "number" && Array.isArray(record.recipes) && typeof record.exportedAt === "string" ? record.formatVersion : undefined;
}

function shoppingItem(item: z.output<typeof itemSchema>): BundleShoppingItem {
  return { ingredientId: item.ingredientId ?? null, name: item.name, amount: item.amount ?? null, unit: item.unit, scales: item.scales, checked: item.checked };
}

function mealPlanOf(plan: NonNullable<ExportData["mealPlan"]>, categoryNames: Map<string, string>, labelTexts: Map<string, string>): BundleMealPlan {
  return {
    fillDays: plan.fillDays,
    showPastDays: plan.showPastDays,
    useUpIngredients: plan.useUpIngredients,
    slots: plan.slots.map((slot) => ({ key: slot.id, name: slot.name, mealSlot: slot.key ?? null, position: slot.position })),
    rules: plan.rules.map((rule) => ({
      name: rule.name,
      slotKeys: rule.slotIds,
      weekdays: rule.weekdays,
      categoryNames: rule.categoryIds.flatMap((categoryId) => (categoryNames.has(categoryId) ? [categoryNames.get(categoryId)!] : [])),
      labelText: rule.labelId ? (labelTexts.get(rule.labelId) ?? null) : null,
      labelScope: rule.labelScope,
      maxTotalMinutes: rule.maxTotalMinutes ?? null,
      maxDifficulty: rule.maxDifficulty ?? null,
      noRepeatDays: rule.noRepeatDays ?? null,
      notCookedDays: rule.notCookedDays ?? null,
    })),
    entries: plan.entries.map((entry) => ({ date: entry.date, slotKey: entry.slotId, title: entry.title, recipeKey: entry.recipeId ?? null, servings: entry.servings ?? null, note: entry.note, sourceType: entry.source.type, ruleName: entry.source.ruleName ?? null })),
  };
}

function shoppingListOf(list: NonNullable<ExportData["shoppingList"]>): BundleShoppingList {
  return {
    recipes: list.recipes.map((group) => ({ recipeKey: group.recipeId ?? null, recipeTitle: group.recipeTitle, amountMultiplier: group.amountMultiplier, amountsTo: group.amountsTo, partial: group.partial, items: group.items.map(shoppingItem) })),
    manual: list.manual.map(shoppingItem),
  };
}

/**
 * Reads a Risu export (`export.json` of the zip, or the old JSON export) into the bundle. `pictureAt` gives the
 * reader of a picture path of the zip; the old export has none (its pictures are links to the old server).
 */
export function readRisuExport(value: unknown, pictureAt: (path: string) => PictureSource | null): ImportBundle {
  const data = exportSchema.parse(value);
  const profile = data.profile;
  const bundle = emptyBundle({ name: profile?.displayName || profile?.name || profile?.username || null, exportedAt: data.exportedAt ?? null });
  const categoryNames = new Map(data.categories.map((category) => [category.id, category.name]));
  const labelTexts = new Map(data.labels.map((label) => [label.id, label.text]));
  const own = new Set(data.recipes.map((recipe) => recipe.id));
  const labelsOf = new Map<string, string[]>();
  for (const assignment of data.labelAssignments) {
    // Labels on saved recipes of other people go with those references
    if (own.has(assignment.recipeId) && labelTexts.has(assignment.labelId)) {
      labelsOf.set(assignment.recipeId, [...(labelsOf.get(assignment.recipeId) ?? []), labelTexts.get(assignment.labelId)!]);
    }
  }

  // A picture the file names but does not hold is counted, so the summary can say it is missing
  const picture = (path: string) => {
    const read = pictureAt(path);
    if (!read) {
      warn(bundle, "picture_unreadable");
    }
    return read;
  };
  for (const recipe of data.recipes) {
    const stepPictures: Record<string, PictureSource> = {};
    for (const [stepId, path] of Object.entries(recipe.stepPictureFiles)) {
      const read = picture(path);
      if (read) {
        stepPictures[stepId] = read;
      }
    }
    addRecipe(bundle, recipe as unknown as RecipeDraft, {
      key: recipe.id,
      categories: recipe.categoryIds.flatMap((categoryId) => (categoryNames.has(categoryId) ? [categoryNames.get(categoryId)!] : [])),
      labels: labelsOf.get(recipe.id) ?? [],
      rating: recipe.rating,
      createdAt: recipe.createdAt,
      cover: recipe.coverFile ? picture(recipe.coverFile) : null,
      stepPictures,
    });
  }

  const imported = new Set(bundle.recipes.map((recipe) => recipe.key));
  bundle.collections = data.collections.map((collection) => {
    const recipeKeys = collection.recipeIds.filter((recipeId) => imported.has(recipeId));
    bundle.references.otherEntries += collection.recipeIds.filter((recipeId) => !own.has(recipeId)).length;
    return { name: collection.name, description: collection.description, recipeKeys, cover: collection.coverFile ? picture(collection.coverFile) : null };
  });
  for (const event of data.cooked) {
    const cookedAt = new Date(event.cookedAt);
    if (imported.has(event.recipeId) && !Number.isNaN(cookedAt.getTime())) {
      bundle.cooked.push({ recipeKey: event.recipeId, cookedAt });
    } else if (!own.has(event.recipeId)) {
      bundle.references.otherEntries += 1;
    }
  }
  // Stars on one's own recipes are part of the recipe; this list only holds those given to other people's
  bundle.references.otherEntries += data.ratings.length;
  bundle.references.savedRecipes = data.saved.length;
  bundle.references.savedCollections = data.savedCollections.length;
  bundle.mealPlan = data.mealPlan ? mealPlanOf(data.mealPlan, categoryNames, labelTexts) : null;
  bundle.shoppingList = data.shoppingList ? shoppingListOf(data.shoppingList) : null;
  return bundle;
}

/** The old export only links to its pictures on the old server, which an import cannot fetch */
export function linkedPictureCount(value: unknown): number {
  const data = exportSchema.parse(value);
  return data.recipes.reduce((sum, recipe) => sum + (recipe.coverUrl ? 1 : 0) + Object.keys(recipe.stepPictureUrls).length, 0);
}
