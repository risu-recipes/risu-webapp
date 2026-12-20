import type { JsonObject } from "./jsonLd";
import { collectNodes, jsonLdBlocks, typesOf } from "./jsonLd";

export interface FoundRecipe {
  node: JsonObject;
  byId: Map<string, JsonObject>;
  /** The name of the site, from a WebSite or publisher node of the same page */
  siteName?: string;
}

const hasContent = (node: JsonObject) => node.recipeIngredient !== undefined || node.ingredients !== undefined || node.recipeInstructions !== undefined;

/** The schema.org Recipe of a page: the first one with ingredients or steps (a roundup page may list several) */
export function findRecipe(html: string): FoundRecipe | undefined {
  const { nodes, byId } = collectNodes(jsonLdBlocks(html));
  const recipes = nodes.filter((node) => typesOf(node).includes("Recipe") && typeof node.name === "string");
  const node = recipes.find((recipe) => recipe.recipeIngredient !== undefined && recipe.recipeInstructions !== undefined) ?? recipes.find(hasContent);
  if (!node) {
    return undefined;
  }
  const site = nodes.find((candidate) => typesOf(candidate).includes("WebSite") && typeof candidate.name === "string");
  return { node, byId, siteName: typeof site?.name === "string" ? site.name : undefined };
}
