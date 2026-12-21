import type { FoundRecipe } from "../../recipes/import/schemaRecipe";
import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { jsonLdBlocks } from "../../recipes/import/jsonLd";
import { emptyBundle } from "../bundle";
import { addSchemaRecipe, schemaRecipesOf } from "./schemaOrgRecipes";

const isHtml = (file: ImportFile) => ["html", "htm"].includes(file.extension) || /^\s*(?:<!doctype html|<html)/i.test(new TextDecoder().decode(file.head));

async function recipesOf(file: ImportFile): Promise<{ found: FoundRecipe[]; htmlLang?: string }> {
  if (file.zip) {
    return { found: [] };
  }
  if (isHtml(file)) {
    const html = await file.text().catch(() => "");
    return { found: schemaRecipesOf(jsonLdBlocks(html)), htmlLang: /<html[^>]*?[\s"']lang\s*=\s*["']?([\w-]+)/i.exec(html)?.[1] };
  }
  const json = await file.json();
  return { found: json === undefined ? [] : schemaRecipesOf([json]) };
}

/**
 * schema.org Recipe JSON-LD: a `.json` file (one recipe, a list or a graph) or a saved web page whose JSON-LD holds
 * recipes. The mapping is the one of the import from a link (lib/recipes/import).
 */
export const schemaOrg: ImportFormatModule = {
  id: "schema-org",
  detect: async (file) => (await recipesOf(file)).found.length > 0,
  read: async (file) => {
    const bundle = emptyBundle();
    const { found, htmlLang } = await recipesOf(file);
    for (const recipe of found) {
      addSchemaRecipe(bundle, recipe, { htmlLang });
    }
    return bundle;
  },
};
