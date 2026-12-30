import type { ImportedRecipeResult } from "@risu/shared/recipe";
import type { ImportedPicture, RecipeImporter } from "./recipeImporter";
import { Buffer } from "node:buffer";

export const coverFrom = (picture: ImportedPicture | undefined): ImportedRecipeResult["cover"] => (picture ? { contentType: picture.contentType, data: Buffer.from(picture.bytes).toString("base64") } : null);

/** Null without a picture or when it cannot be had */
export async function coverOf(importer: RecipeImporter, pictureUrl: string | undefined): Promise<ImportedRecipeResult["cover"]> {
  return coverFrom(pictureUrl ? await importer.fetchPicture(pictureUrl) : undefined);
}
