import type { JsonObject } from "../../json";
import { collectNodes, jsonLdBlocks, typesOf } from "./jsonLd";

export interface FoundRecipe {
  node: JsonObject;
  byId: Map<string, JsonObject>;
  /** The name of the site, from a WebSite or publisher node of the same page */
  siteName?: string;
}

const hasContent = (node: JsonObject) => node.recipeIngredient !== undefined || node.ingredients !== undefined || node.recipeInstructions !== undefined;

/** Every schema.org Recipe with a name and ingredients or steps in the JSON-LD blocks */
export function schemaRecipesOf(blocks: unknown[]): FoundRecipe[] {
  const { nodes, byId } = collectNodes(blocks);
  const site = nodes.find((candidate) => typesOf(candidate).includes("WebSite") && typeof candidate.name === "string");
  return nodes
    .filter((node) => typesOf(node).includes("Recipe") && typeof node.name === "string" && hasContent(node))
    .map((node) => ({ node, byId, siteName: typeof site?.name === "string" ? site.name : undefined }));
}

/** The schema.org Recipe of a page: one with ingredients and steps, else the first with either (a roundup page may list several) */
export function findRecipe(html: string): FoundRecipe | undefined {
  const recipes = schemaRecipesOf(jsonLdBlocks(html));
  return recipes.find(({ node }) => node.recipeIngredient !== undefined && node.recipeInstructions !== undefined) ?? recipes[0];
}
