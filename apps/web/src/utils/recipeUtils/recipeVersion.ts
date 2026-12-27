import type { LiveState } from "@/contexts/liveContext";

/** Goes up when the recipe changed or changes may have been missed */
export function recipeVersionOf({ changedRecipes, recipeResyncs }: Pick<LiveState, "changedRecipes" | "recipeResyncs">, id: string): number {
  return recipeResyncs + (changedRecipes[id] ?? 0);
}
