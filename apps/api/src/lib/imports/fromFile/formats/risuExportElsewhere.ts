import type { OutsideRecipe } from "../../../recipes/outsideRecipe";
import type { BundleCookedElsewhere } from "../bundle";
import { peerKeySchema, peerRecipeSchema, serverNameMaxLength } from "@risu/shared/peer";
import { recipeLimits } from "@risu/shared/recipe";
import { isSourceKey } from "@risu/shared/source";
import { z } from "zod";
import { splitRef } from "../../../recipes/recipeRef";
import { dateOf } from "../recipeDraft";

/** What a Risu export says about recipes of other servers and sources. Untrusted: keys and ids become part of addresses */

const recipeIdSchema = peerRecipeSchema.shape.id;
const serverKeySchema = z.union([peerKeySchema, z.string().regex(/^[\w.-]{1,100}$/).refine(isSourceKey)]);

export const cookedElsewhereSchema = z
  .object({ serverKey: serverKeySchema, recipeId: recipeIdSchema, title: z.string().min(1).max(recipeLimits.title), cookedAt: z.iso.datetime().refine((time) => dateOf(time) !== null, "Cooked in the future") })
  .transform(({ serverKey, cookedAt, ...entry }): BundleCookedElsewhere => ({ ...entry, peerKey: serverKey, cookedAt: new Date(cookedAt) }));

/** An unreadable one is null: its meal keeps the title */
export const plannedCopySchema = z
  .object({ server: z.object({ key: serverKeySchema, name: z.string().min(1).transform((name) => name.slice(0, serverNameMaxLength)) }), originalUrl: z.url({ protocol: /^https?$/ }).nullable().catch(null), recipe: peerRecipeSchema })
  .transform((copy): OutsideRecipe => ({ ...copy, pictures: null }))
  .nullable()
  .catch(null);

export const outsideRefSchema = z
  .string()
  .refine((ref) => {
    const { peerKey, recipeId } = splitRef(ref);
    return serverKeySchema.safeParse(peerKey).success && recipeIdSchema.safeParse(recipeId).success;
  })
  .nullable()
  .catch(null);
