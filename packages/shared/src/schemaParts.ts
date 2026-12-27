import { z } from "zod";

export const idSchema = z.string().min(1).max(64);

export const maxSearchLength = 100;

/** `size` is the default, `max` the cap */
export function pageFields({ size, max }: { size: number; max: number }) {
  return {
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(max).default(size),
  };
}

/** For PATCH bodies: `schema.refine(...atLeastOneField)` */
export const atLeastOneField = [(patch: object) => Object.keys(patch).length > 0, "Send at least one field"] as const;
