import type { BundleMealPlan, BundleShoppingItem, BundleShoppingList, ImportBundle, PictureSource } from "../bundle";
import type { RecipeDraft } from "../recipeDraft";
import { maxCollectionDescriptionLength, maxCollectionNameLength } from "@risu/shared/collection";
import { picturePositionSchema } from "@risu/shared/image";
import { calendarDateSchema, defaultFillDays, entrySourceTypes, maxEntryNoteLength, maxEntryTitleLength, maxFillDays, maxRuleNameLength, maxRules, maxSlotNameLength, maxSlots, ruleInputSchema, ruleLabelScopes, servingsSchema } from "@risu/shared/mealPlan";
import { recipeLimits } from "@risu/shared/recipe";
import { z } from "zod";
import { createGiveWay } from "../../../jobs/giveWay";
import { isObject } from "../../../json";
import { emptyBundle, warn } from "../bundle";
import { addRecipe } from "../recipeDraft";
import { cookedElsewhereSchema, outsideRefSchema, plannedCopySchema } from "./risuExportElsewhere";

// Untrusted: an invalid part is left out instead of failing all
const list = <T extends z.ZodType>(item: T) => z.array(z.unknown()).catch([]).transform((entries) => entries.flatMap((entry) => {
  const parsed = item.safeParse(entry);
  return parsed.success ? [parsed.data as z.output<T>] : [];
}));
const id = z.string().min(1).max(200);
const optionalText = z.string().nullish().catch(null);

const coverPosition = picturePositionSchema.optional().catch(undefined);

const recipeSchema = z.looseObject({
  id,
  title: z.unknown(),
  rating: z.unknown().optional(),
  createdAt: z.unknown().optional(),
  categoryIds: z.array(z.string()).catch([]),
  coverFile: optionalText,
  coverPosition,
  stepPictureFiles: z.record(z.string(), z.string()).catch({}),
});

const itemSchema = z.object({
  ingredientId: z.string().nullish().catch(null),
  name: z.string().max(recipeLimits.ingredientName),
  amount: z.number().min(0).nullish().catch(null),
  unit: z.string().max(recipeLimits.unit).catch(""),
  scales: z.boolean().catch(true),
  checked: z.boolean().catch(false),
});

// App limits, so imports can be saved again
const rule = ruleInputSchema.shape;

const planSchema = z.object({
  fillDays: z.number().int().min(1).max(maxFillDays).catch(defaultFillDays),
  useUpIngredients: z.boolean().catch(true),
  slots: list(z.object({ id, name: z.string().min(1).max(maxSlotNameLength), key: z.string().nullish().catch(null), position: z.number().int().catch(0) })).transform((slots) => slots.sort((a, b) => a.position - b.position).slice(0, maxSlots)),
  rules: list(z.object({
    name: z.string().min(1).max(maxRuleNameLength),
    slotIds: z.array(z.string()).catch([]),
    weekdays: z.array(z.number().int().min(1).max(7)).catch([]),
    categoryIds: z.array(z.string()).catch([]),
    labelId: z.string().nullish().catch(null),
    labelScope: z.enum(ruleLabelScopes).catch("household"),
    maxTotalMinutes: rule.maxTotalMinutes.catch(null),
    maxDifficulty: rule.maxDifficulty.catch(null),
    noRepeatDays: rule.noRepeatDays.catch(null),
    notCookedDays: rule.notCookedDays.catch(null),
    diet: rule.diet.catch(null),
    avoids: rule.avoids.catch([]),
    ignoreDietaryNeeds: rule.ignoreDietaryNeeds.catch(false),
    includeDiscover: rule.includeDiscover.catch(false),
  })).transform((rules) => rules.slice(0, maxRules)),
  entries: list(z.object({
    date: calendarDateSchema,
    slotId: id,
    title: z.string().max(maxEntryTitleLength).catch(""),
    recipeId: z.string().nullish().catch(null),
    copy: z.unknown().optional(),
    servings: servingsSchema.nullish().catch(null),
    note: z.string().catch("").transform((note) => note.slice(0, maxEntryNoteLength)),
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
  cookedElsewhere: list(cookedElsewhereSchema),
  saved: z.array(z.unknown()).catch([]),
  savedCollections: z.array(z.unknown()).catch([]),
  ratings: z.array(z.unknown()).catch([]),
  collections: list(z.object({ name: z.string().min(1).max(maxCollectionNameLength), description: z.string().max(maxCollectionDescriptionLength).catch(""), recipeIds: z.array(z.string()).catch([]), coverFile: optionalText, coverPosition })),
  shoppingList: z.object({
    recipes: list(z.object({ recipeId: z.string().nullish().catch(null), outsideRef: outsideRefSchema, recipeTitle: z.string().max(recipeLimits.title), amountMultiplier: z.number().positive().catch(1), amountsTo: z.object({ amount: z.number().min(0), unit: z.string().max(recipeLimits.unit) }).catch({ amount: 0, unit: "" }), partial: z.boolean().catch(false), items: list(itemSchema) })),
    manual: list(itemSchema),
  }).nullish().catch(null),
  mealPlan: planSchema.nullish().catch(null),
});

type ExportData = z.output<typeof exportSchema>;

export function isRisuExport(value: unknown): boolean {
  return isObject(value) && typeof value.formatVersion === "number" && Array.isArray(value.recipes) && typeof value.exportedAt === "string";
}

function shoppingItem(item: z.output<typeof itemSchema>): BundleShoppingItem {
  return { ingredientId: item.ingredientId ?? null, name: item.name, amount: item.amount ?? null, unit: item.unit, scales: item.scales, checked: item.checked };
}

async function mealPlanOf(plan: NonNullable<ExportData["mealPlan"]>, categoryNames: Map<string, string>, labelTexts: Map<string, string>, giveWay: () => Promise<void>): Promise<BundleMealPlan> {
  const entries: BundleMealPlan["entries"] = [];
  for (const entry of plan.entries) {
    await giveWay();
    entries.push({ date: entry.date, slotKey: entry.slotId, title: entry.title, recipeKey: entry.recipeId ?? null, outside: plannedCopySchema.parse(entry.copy), servings: entry.servings ?? null, note: entry.note, sourceType: entry.source.type, ruleName: entry.source.ruleName ?? null });
  }
  return {
    fillDays: plan.fillDays,
    useUpIngredients: plan.useUpIngredients,
    slots: plan.slots.map((slot) => ({ key: slot.id, name: slot.name, mealSlot: slot.key ?? null })),
    rules: plan.rules.map((rule) => ({
      name: rule.name,
      slotKeys: rule.slotIds,
      weekdays: rule.weekdays,
      categoryNames: rule.categoryIds.flatMap((categoryId) => (categoryNames.has(categoryId) ? [categoryNames.get(categoryId)!] : [])),
      labelText: rule.labelId ? (labelTexts.get(rule.labelId) ?? null) : null,
      labelScope: rule.labelScope,
      maxTotalMinutes: rule.maxTotalMinutes,
      maxDifficulty: rule.maxDifficulty,
      noRepeatDays: rule.noRepeatDays,
      notCookedDays: rule.notCookedDays,
      diet: rule.diet,
      avoids: rule.avoids,
      ignoreDietaryNeeds: rule.ignoreDietaryNeeds,
      includeDiscover: rule.includeDiscover,
    })),
    entries,
  };
}

function shoppingListOf(list: NonNullable<ExportData["shoppingList"]>): BundleShoppingList {
  return {
    recipes: list.recipes.map((group) => ({ recipeKey: group.recipeId ?? null, outsideRef: group.outsideRef, recipeTitle: group.recipeTitle, amountMultiplier: group.amountMultiplier, amountsTo: group.amountsTo, partial: group.partial, items: group.items.map(shoppingItem) })),
    manual: list.manual.map(shoppingItem),
  };
}

/** `pictureAt` returns null for a picture missing from the zip */
export async function readRisuExport(value: unknown, pictureAt: (path: string) => PictureSource | null): Promise<ImportBundle> {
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
      const labels = labelsOf.get(assignment.recipeId) ?? [];
      labels.push(labelTexts.get(assignment.labelId)!);
      labelsOf.set(assignment.recipeId, labels);
    }
  }

  // Missing pictures are counted for the summary
  const picture = (path: string) => {
    const read = pictureAt(path);
    if (!read) {
      warn(bundle, "picture_unreadable");
    }
    return read;
  };
  const giveWay = createGiveWay();
  for (const recipe of data.recipes) {
    await giveWay();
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
      coverPosition: recipe.coverPosition,
      stepPictures,
    });
  }

  const imported = new Set(bundle.recipes.map((recipe) => recipe.key));
  bundle.collections = data.collections.map((collection) => {
    const recipeKeys = collection.recipeIds.filter((recipeId) => imported.has(recipeId));
    bundle.references.otherEntries += collection.recipeIds.filter((recipeId) => !own.has(recipeId)).length;
    return { name: collection.name, description: collection.description, recipeKeys, cover: collection.coverFile ? picture(collection.coverFile) : null, coverPosition: collection.coverPosition };
  });
  for (const event of data.cooked) {
    const cookedAt = new Date(event.cookedAt);
    if (imported.has(event.recipeId) && !Number.isNaN(cookedAt.getTime())) {
      bundle.cooked.push({ recipeKey: event.recipeId, cookedAt });
    } else if (!own.has(event.recipeId)) {
      bundle.references.otherEntries += 1;
    }
  }
  bundle.cookedElsewhere = data.cookedElsewhere;
  // Own stars are part of the recipe; this list is for others'
  bundle.references.otherEntries += data.ratings.length;
  bundle.references.savedRecipes = data.saved.length;
  bundle.references.savedCollections = data.savedCollections.length;
  bundle.mealPlan = data.mealPlan ? await mealPlanOf(data.mealPlan, categoryNames, labelTexts, giveWay) : null;
  bundle.shoppingList = data.shoppingList ? shoppingListOf(data.shoppingList) : null;
  return bundle;
}
