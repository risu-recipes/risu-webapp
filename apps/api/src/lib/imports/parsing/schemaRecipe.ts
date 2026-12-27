import type { JsonObject } from "../../json";
import { collectNodes, jsonLdBlocks, typesOf } from "./jsonLd";

export interface FoundRecipe {
  node: JsonObject;
  byId: Map<string, JsonObject>;
  /** The name of the site, from a WebSite or publisher node of the same page */
  siteName?: string;
}

const hasContent = (node: JsonObject) => node.recipeIngredient !== undefined || node.ingredients !== undefined || node.recipeInstructions !== undefined;

/** Needs a name and ingredients or steps */
export function schemaRecipesOf(blocks: unknown[]): FoundRecipe[] {
  const { nodes, byId } = collectNodes(blocks);
  const site = nodes.find((candidate) => typesOf(candidate).includes("WebSite") && typeof candidate.name === "string");
  return nodes
    .filter((node) => typesOf(node).includes("Recipe") && typeof node.name === "string" && hasContent(node))
    .map((node) => ({ node, byId, siteName: typeof site?.name === "string" ? site.name : undefined }));
}

/**
 * Prefers a recipe with both ingredients and steps, else takes the first with either (roundup pages list
 * several)
 */
export function findRecipe(html: string): FoundRecipe | undefined {
  const recipes = schemaRecipesOf(jsonLdBlocks(html));
  return recipes.find(({ node }) => node.recipeIngredient !== undefined && node.recipeInstructions !== undefined) ?? recipes[0];
}
