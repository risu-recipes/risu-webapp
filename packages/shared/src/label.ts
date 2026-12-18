import { z } from "zod";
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
  .refine((patch) => Object.keys(patch).length > 0, "Send at least one field");

/** Body of `PUT /api/v1/admin/labels/order`: every label id, in the new order */
export const labelOrderSchema = z.object({ ids: z.array(z.string().min(1)).max(500) });

/** Body of `PUT /api/v1/recipes/:id/labels` */
export const recipeLabelsSchema = z.object({
  labelIds: z.array(z.string().min(1).max(64)).max(100).transform((ids) => [...new Set(ids)]),
});

export type LabelInput = z.output<typeof labelInputSchema>;
export type LabelPatch = z.output<typeof labelPatchSchema>;

/** `GET /api/v1/labels`, in the order the admin set */
export interface Label extends LabelInput {
  id: string;
  position: number;
}
