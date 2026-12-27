import type { Recipe, RecipeInput } from "@risu/shared/recipe";
import { recipeFieldsSchema, recipeInputSchema, recipeLimits, stepSchema } from "@risu/shared/recipe";
import { z } from "zod";
import { keepStepIds } from "./keepStepIds";

/** A field left out of a patch must stay, not fall back to the default */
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

// Must not invent step ids: keepStepIds restores them by place
const stepGroupsWithOptionalIds = z
  .array(z.object({ name: z.string().max(recipeLimits.groupName).default(""), steps: z.array(stepSchema.extend({ id: stepSchema.shape.id.unwrap().optional() })).max(recipeLimits.stepsPerGroup) }))
  .max(recipeLimits.groups);

/** Checked against the full schema once merged */
export const recipePatchSchema = z
  .object(Object.fromEntries(Object.entries({ ...recipeFieldsSchema.shape, stepCategories: stepGroupsWithOptionalIds }).map(([name, schema]) => [name, withoutDefault(schema).optional()])))
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), "Send at least one field to change");

/** Sent fields replace current ones as a whole */
export function applyRecipePatch(recipe: Recipe, patch: Record<string, unknown>): RecipeInput {
  const current = Object.fromEntries(fieldNames.map((name) => [name, recipe[name]]));
  const sent = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
  return recipeInputSchema.parse(keepStepIds({ ...current, ...sent }, recipe));
}
