import type { FoundRecipe } from "../../parsing/schemaRecipe";
import type { ImportBundle } from "../bundle";
import type { ImportFile } from "../importFile";
import type { ImportFormatModule } from "./importFormat";
import { createGiveWay } from "../../../jobs/giveWay";
import { pageLanguageOf } from "../../parsing/html";
import { jsonLdBlocks } from "../../parsing/jsonLd";
import { schemaRecipesOf } from "../../parsing/schemaRecipe";
import { categoryNamesOf, toRecipeJson } from "../../parsing/toRecipeJson";
import { emptyBundle } from "../bundle";
import { addRecipe } from "../recipeDraft";

const isHtml = (file: ImportFile) => ["html", "htm"].includes(file.extension) || /^\s*(?:<!doctype html|<html)/i.test(new TextDecoder().decode(file.head));

async function recipesOf(file: ImportFile): Promise<{ found: FoundRecipe[]; htmlLang?: string }> {
  if (file.zip) {
    return { found: [] };
  }
  if (isHtml(file)) {
    const html = await file.text().catch(() => "");
    return { found: schemaRecipesOf(jsonLdBlocks(html)), htmlLang: pageLanguageOf(html) };
  }
  const json = await file.json();
  return { found: json === undefined ? [] : schemaRecipesOf([json]) };
}

/**
 * Adds a schema.org Recipe through the same mapping as the import from a link (ingredient parser, ISO durations,
 * yield, sections). A picture's address is never fetched.
 */
function addSchemaRecipe(bundle: ImportBundle, found: FoundRecipe, htmlLang: string | undefined): void {
  const url = typeof found.node.url === "string" && URL.canParse(found.node.url) ? found.node.url : "";
  addRecipe(bundle, toRecipeJson(found, { url, htmlLang }, []), { categories: categoryNamesOf(found), createdAt: found.node.dateCreated });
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
    const giveWay = createGiveWay();
    for (const recipe of found) {
      await giveWay();
      addSchemaRecipe(bundle, recipe, htmlLang);
    }
    return bundle;
  },
};
