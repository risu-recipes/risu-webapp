import type { RecipeSummary } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../../context";
import { recipeListQuerySchema } from "@risu/shared/recipe";
import { libraryWhere } from "../../recipes/readerScopes";
import { narrowByQuery, pageOf } from "../../recipes/recipeList";

const maxWords = 6;
const maxPerWord = 20;
const maxWithoutWords = 60;

export interface LibrarySearch {
  words: string[];
  /** 0 for any */
  maxMinutes: number;
  /** Those cooked longest ago or never first, instead of the best match */
  notCookedLately: boolean;
}

/** What the person sees on their start page: own, saved and household recipes with any of the words */
export function searchLibrary(ctx: ServiceCtx, viewer: { id: string }, { words, maxMinutes, notCookedLately }: LibrarySearch): RecipeSummary[] {
  const totalTimeUnder = maxMinutes > 0 ? (Math.min(Math.round(maxMinutes), 24 * 60) + 1) * 60 : undefined;
  const asked = words.map((word) => word.trim().slice(0, 100)).filter(Boolean).slice(0, maxWords);
  const found = (asked.length > 0 ? asked : [undefined]).flatMap((q) => {
    const query = { ...recipeListQuerySchema.parse({}), q, sort: notCookedLately ? "notCookedRecently" as const : "relevance" as const, totalTimeUnder, page: 1, pageSize: q ? maxPerWord : maxWithoutWords };
    const where = narrowByQuery(ctx, viewer, query, libraryWhere(ctx, viewer.id));
    return where ? pageOf(ctx, viewer, query, where).items : [];
  });
  return [...new Map(found.map((recipe) => [recipe.id, recipe])).values()];
}
