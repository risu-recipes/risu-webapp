import { z } from "zod";
import { atLeastOneField, idSchema } from "./schemaParts";
import { labelIconIds, tintIds } from "./visuals";

export const labelTextMaxLength = 30;

/** Default labels carry a stable key, so today's recipe `status` can be mapped onto them */
export const defaultLabelKeys = ["new", "verified", "needsWork", "toTry"] as const;
export type DefaultLabelKey = (typeof defaultLabelKeys)[number];

export const labelInputSchema = z.object({
  text: z.string().trim().min(1).max(labelTextMaxLength),
  /** A tint id */
  color: z.enum(tintIds),
  icon: z.enum(labelIconIds),
});

export const labelPatchSchema = labelInputSchema
  .partial()
  .refine(...atLeastOneField);

/** Body of `PUT /api/v1/recipes/:id/labels` */
export const recipeLabelsSchema = z.object({
  labelIds: z.array(idSchema).max(100).transform((ids) => [...new Set(ids)]),
});

export type LabelInput = z.output<typeof labelInputSchema>;
export type LabelPatch = z.output<typeof labelPatchSchema>;

/** `GET /api/v1/labels`, sorted by text */
export interface Label extends LabelInput {
  id: string;
}
