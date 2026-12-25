import { z } from "zod";

/** The id of something this server made */
export const idSchema = z.string().min(1).max(64);

/** How long the search text of a list may be; a search field takes no more */
export const maxSearchLength = 100;

/** The `page` and `pageSize` of a list's query: `size` entries when not asked for, at most `max` */
export function pageFields({ size, max }: { size: number; max: number }) {
  return {
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(max).default(size),
  };
}

/** For `refine` on the body of a PATCH, where every field is optional: `schema.refine(...atLeastOneField)` */
export const atLeastOneField = [(patch: object) => Object.keys(patch).length > 0, "Send at least one field"] as const;
