import type { RecipeMeta } from "@risu/shared/recipe";
import type { Db } from "../../db/connection";
import { and, eq, inArray } from "drizzle-orm";
import { images } from "../../db/schema";

export type RecipeImageInfo = Pick<RecipeMeta, "hasCover" | "stepPictureIds" | "imageVersion">;

/** What the images table says about the recipes, in one query for all of them */
export function imageInfoFor(db: Db, recipeIds: string[]): Map<string, RecipeImageInfo> {
  const info = new Map<string, RecipeImageInfo>(recipeIds.map((id) => [id, { hasCover: false, stepPictureIds: [], imageVersion: 0 }]));
  if (recipeIds.length === 0) {
    return info;
  }
  const rows = db
    .select({ recipeId: images.ownerId, kind: images.kind, stepId: images.stepId, updatedAt: images.updatedAt })
    .from(images)
    .where(and(eq(images.ownerType, "recipe"), inArray(images.ownerId, recipeIds)))
    .all();
  for (const row of rows) {
    const entry = info.get(row.recipeId);
    if (!entry) {
      continue;
    }
    if (row.kind === "cover") {
      entry.hasCover = true;
    } else if (row.kind === "step" && row.stepId) {
      entry.stepPictureIds.push(row.stepId);
    }
    entry.imageVersion = Math.max(entry.imageVersion, row.updatedAt.getTime());
  }
  return info;
}
