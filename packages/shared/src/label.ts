import { z } from "zod";
import { atLeastOneField, idSchema } from "./schemaParts";
import { labelIconIds, tintIds } from "./visuals";

export const labelTextMaxLength = 30;

/** Stable keys of the default labels */
export const defaultLabelKeys = ["new", "verified", "needsWork", "toTry"] as const;
export type DefaultLabelKey = (typeof defaultLabelKeys)[number];

export const labelInputSchema = z.object({
  text: z.string().trim().min(1).max(labelTextMaxLength),
  color: z.enum(tintIds),
  icon: z.enum(labelIconIds),
});

export const labelPatchSchema = labelInputSchema
  .partial()
  .refine(...atLeastOneField);

export const recipeLabelsSchema = z.object({
  labelIds: z.array(idSchema).max(100).transform((ids) => [...new Set(ids)]),
});

export type LabelInput = z.output<typeof labelInputSchema>;
export type LabelPatch = z.output<typeof labelPatchSchema>;

/** `GET /api/v1/labels`, sorted by text */
export interface Label extends LabelInput {
  id: string;
}
