import type { RecipeDraft } from "@/models/recipe";
import { ingredientFoodSchema, recipeFieldsSchema } from "@risu/shared/recipe";
import { stepTimerSchema } from "@risu/shared/stepTimer";
import { z } from "zod";
import { i18n } from "@/i18n/i18n";
import { getDefaultRecipe } from "@/models/recipe";
import { generateId } from "@/utils/idUtils";

const ingredientSchema = z
  .object({
    id: z.string().default(generateId),
    name: z.string(),
    amount: z.number().default(0),
    unit: z.string().default(""),
    scales: z.boolean().optional(),
    // null is accepted (and dropped), as an AI may write it for "none"
    info: z.string().nullish(),
    // Accepted as another name for info, as an AI may use that word
    description: z.string().nullish(),
    // A food id the app would refuse is dropped: the ingredient is then matched by its name
    food: ingredientFoodSchema.optional().catch(undefined),
  })
  .transform(({ description, info, food, ...rest }) => {
    const ingredient = food === undefined ? rest : { ...rest, food };
    // An empty info does not hide a filled description
    const text = info?.trim() || description?.trim();
    return text ? { ...ingredient, info: text } : ingredient;
  });

const stepSchema = z
  .object({
    id: z.string().default(generateId),
    text: z.string(),
    ingredientRefs: z.array(z.string()).default([]),
    // A timer the app would refuse (or null from an AI) is dropped: the step then times what its text says
    timer: stepTimerSchema.optional().catch(undefined),
  })
  .transform(({ timer, ...step }) => (timer === undefined ? step : { ...step, timer }));

/** An AI or an older export names a category by label, ours by name */
const categorySchema = z
  .object({
    id: z.string().default(""),
    name: z.string().optional(),
    label: z.string().optional(),
  })
  .transform(({ id, name, label }) => ({ id, name: name ?? label ?? "" }));

/** Whole numbers the API accepts, from whatever number an AI wrote */
const wholeNumber = (min: number, max = Number.MAX_SAFE_INTEGER) =>
  z.number().transform((value) => Math.min(max, Math.max(min, Math.round(value))));

/**
 * Shape of a recipe that can be imported (pasted AI answer or file). Only the
 * title is required; unknown fields are dropped (identity, owner, visibility,
 * photo and labels stay with the editor), so every field of a recipe has to be here.
 *
 * The import from a file reads the same format with a reader of its own (`risuRecipes.ts` in the API): this one says what
 * is wrong, as somebody sits in front of it, that one takes what it can and goes on with the next recipe. What both must
 * read alike is in `testRecipeJson.ts` (packages/shared).
 */
export const recipeSchema = z.object({
  title: z.string().trim().min(1, { error: () => i18n.t("editor:import.titleRequired") }),
  description: z.string().optional(),
  language: recipeFieldsSchema.shape.language.optional().catch(undefined),
  categoryIds: z.array(z.string()).optional(),
  categories: z.array(categorySchema).optional(),
  difficulty: wholeNumber(0, 5).optional(),
  // 0 stands for "not rated"
  rating: wholeNumber(0, 5).nullable().transform((value) => value || null).optional(),
  prepTime: wholeNumber(0).optional(),
  cookingTime: wholeNumber(0).optional(),
  ingredientCategories: z
    .array(
      z.object({
        name: z.string().default(""),
        ingredients: z.array(ingredientSchema),
      })
    )
    .optional(),
  amountsTo: z
    .object({ amount: z.number().min(0), unit: z.string().default("") })
    .optional(),
  stepCategories: z
    .array(
      z.object({ name: z.string().default(""), steps: z.array(stepSchema) })
    )
    .optional(),
  note: z.string().optional(),
  sources: z
    .array(z.object({ name: z.string().default(""), url: z.string().default("") }))
    .optional(),
} satisfies Record<Exclude<keyof RecipeDraft, "visibility"> | "categories", z.ZodType>);

/**
 * The recipe fields of the import, with the categories it named (matched by id or name when the editor
 * opens). The language is only set when the import names one: the editor otherwise uses the app's.
 */
export type ImportedRecipe = Omit<RecipeDraft, "language"> & {
  language?: string;
  categories: { id: string; name: string }[];
};

export type RecipeParseResult =
  | { success: true; recipe: ImportedRecipe } |
  { success: false; error: string };

type Group = Record<string, unknown>;

/** Where the row at `path` stands in the whole list of ingredients or steps (from 1, over all groups), as the editor counts them */
function positionOf(value: unknown, groupsKey: string, rowsKey: string, [groupIndex, rowIndex]: [number, number]): number {
  const groups = (value as Group | null)?.[groupsKey];
  const before = Array.isArray(groups) ? groups.slice(0, groupIndex).reduce((sum: number, group: Group) => sum + (Array.isArray(group?.[rowsKey]) ? (group[rowsKey] as unknown[]).length : 0), 0) : 0;
  return before + rowIndex + 1;
}

/** A missing step text or ingredient name in plain words ("Step 3 has no text"); undefined for any other problem */
function describeIssue(issue: z.core.$ZodIssue, value: unknown): string | undefined {
  const [groupsKey, groupIndex, rowsKey, rowIndex, field] = issue.path;
  // Only a missing value: a text of the wrong type is not "no text"
  if (issue.code !== "invalid_type" || !issue.message.includes("undefined") || typeof groupIndex !== "number" || typeof rowIndex !== "number") return undefined;
  if (groupsKey === "stepCategories" && rowsKey === "steps" && field === "text") {
    return i18n.t("editor:import.stepNoText", { position: positionOf(value, groupsKey, rowsKey, [groupIndex, rowIndex]) });
  }
  if (groupsKey === "ingredientCategories" && rowsKey === "ingredients" && field === "name") {
    return i18n.t("editor:import.ingredientNoName", { position: positionOf(value, groupsKey, rowsKey, [groupIndex, rowIndex]) });
  }
  return undefined;
}

/**
 * Readable description of the first problem, e.g. `ingredientCategories › 1 › amount: …`; a missing step text or
 * ingredient name is said in words. `value` is what was validated, to count the rows across groups.
 */
export function formatSchemaError(error: z.ZodError, value?: unknown): string {
  const [first, ...rest] = error.issues;
  const path = first.path.join(" › ");
  const message = describeIssue(first, value) ?? (path ? `${path}: ${first.message}` : first.message);
  return rest.length > 0
    ? i18n.t("editor:import.moreProblems", { message, count: rest.length })
    : message;
}

/** Validates a parsed JSON value and fills missing fields with the defaults. */
export function parseRecipe(value: unknown): RecipeParseResult {
  const result = recipeSchema.safeParse(value);
  if (!result.success) {
    return { success: false, error: formatSchemaError(result.error, value) };
  }
  const { language: _language, ...defaults } = getDefaultRecipe();
  // An import that does not say what it makes stays unscaled: guessing a yield would be wrong as often as right
  return { success: true, recipe: { ...defaults, amountsTo: { amount: 0, unit: "" }, categories: [], ...result.data } };
}

/** The line of the syntax error, when the engine names the position; else a general message. */
export function describeJsonError(text: string, error: unknown): string {
  const position = /position (\d+)/.exec(error instanceof Error ? error.message : "")?.[1];
  if (position === undefined) return i18n.t("editor:import.notJson");
  const line = text.slice(0, Number(position)).split("\n").length;
  return i18n.t("editor:import.notJsonAt", { line });
}

/** Parses and validates the JSON text of an imported recipe. */
export function parseRecipeJson(text: string): RecipeParseResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { success: false, error: describeJsonError(text, error) };
  }
  return parseRecipe(value);
}
