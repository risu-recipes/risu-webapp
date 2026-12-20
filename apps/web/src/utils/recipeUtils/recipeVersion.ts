import type { LiveState } from "../../contexts/liveContext";

/** A number that goes up whenever the recipe with this id changed (or changes may have been missed), to key a load on */
export function recipeVersionOf({ changedRecipes, recipeResyncs }: Pick<LiveState, "changedRecipes" | "recipeResyncs">, id: string): number {
  return recipeResyncs + (changedRecipes[id] ?? 0);
}
