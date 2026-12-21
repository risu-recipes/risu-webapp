import type { FoundRecipe } from "../../recipes/import/schemaRecipe";
import type { ImportBundle, PictureSource } from "../bundle";
import { collectNodes, typesOf } from "../../recipes/import/jsonLd";
import { categoryNamesOf, toRecipeJson } from "../../recipes/import/toRecipeJson";
import { addRecipe } from "../recipeDraft";

const hasContent = (node: Record<string, unknown>) => node.recipeIngredient !== undefined || node.ingredients !== undefined || node.recipeInstructions !== undefined;

/** Every schema.org Recipe with a name and ingredients or steps in the JSON-LD blocks */
export function schemaRecipesOf(blocks: unknown[]): FoundRecipe[] {
  const { nodes, byId } = collectNodes(blocks);
  const site = nodes.find((candidate) => typesOf(candidate).includes("WebSite") && typeof candidate.name === "string");
  return nodes
    .filter((node) => typesOf(node).includes("Recipe") && typeof node.name === "string" && hasContent(node))
    .map((node) => ({ node, byId, siteName: typeof site?.name === "string" ? site.name : undefined }));
}

/**
 * Adds a schema.org Recipe through the same mapping as the import from a link (ingredient parser, ISO durations,
 * yield, sections). Pictures are only taken from the file (`cover`): a picture's address is never fetched.
 */
export function addSchemaRecipe(bundle: ImportBundle, found: FoundRecipe, options: { htmlLang?: string; key?: string; cover?: PictureSource | null; createdAt?: unknown } = {}): void {
  const url = typeof found.node.url === "string" && URL.canParse(found.node.url) ? found.node.url : "";
  const recipe = toRecipeJson(found, { url, htmlLang: options.htmlLang }, []);
  addRecipe(bundle, recipe, { key: options.key, categories: categoryNamesOf(found), cover: options.cover, createdAt: options.createdAt ?? found.node.dateCreated });
}
