import type { Recipe, RecipeInput } from "@risu/shared/recipe";
import { recipeFieldsSchema, recipeInputSchema, recipeLimits, stepSchema } from "@risu/shared/recipe";
import { z } from "zod";
import { keepStepIds } from "./keepStepIds";

/** A field without its default: in a patch, a field left out must stay as it is, not fall back to the default */
function withoutDefault(schema: z.ZodType): z.ZodType {
  if (schema instanceof z.ZodDefault) {
    return schema.unwrap() as z.ZodType;
  }
  if (schema instanceof z.ZodPipe && schema.in instanceof z.ZodDefault) {
    return (schema.in.unwrap() as z.ZodType).pipe(schema.out as z.ZodTransform);
  }
  return schema;
}

const fieldNames = Object.keys(recipeFieldsSchema.shape) as (keyof RecipeInput)[];

// A step sent without an id keeps the id of the step at its place (see keepStepIds), so the patch must not invent one
const stepGroupsWithOptionalIds = z
  .array(z.object({ name: z.string().max(recipeLimits.groupName).default(""), steps: z.array(stepSchema.extend({ id: stepSchema.shape.id.unwrap().optional() })).max(recipeLimits.stepsPerGroup) }))
  .max(recipeLimits.groups);

/** Any subset of the recipe fields; checked against the full recipe schema once merged with what is there */
export const recipePatchSchema = z
  .object(Object.fromEntries(Object.entries({ ...recipeFieldsSchema.shape, stepCategories: stepGroupsWithOptionalIds }).map(([name, schema]) => [name, withoutDefault(schema).optional()])))
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), "Send at least one field to change");

/** The recipe as it should be after the patch: fields sent replace the current ones as a whole, the rest stay */
export function applyRecipePatch(recipe: Recipe, patch: Record<string, unknown>): RecipeInput {
  const current = Object.fromEntries(fieldNames.map((name) => [name, recipe[name]]));
  const sent = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
  return recipeInputSchema.parse(keepStepIds({ ...current, ...sent }, recipe));
}
