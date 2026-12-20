import type { Page } from "@risu/shared/page";
import type { RecipeListQuery, RecipeStub, RecipeSummary } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import { recipeListQuerySchema } from "@risu/shared/recipe";
import { and, eq, inArray, or } from "drizzle-orm";
import { recipes } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { householdMembersOf, narrowByQuery, pageOf } from "./recipes";
import { availableSavedIds, stubsFor } from "./saved";

/**
 * `scope=all`: the viewer's own recipes and the ones they saved, for the main list. `source` narrows it to
 * `own` or `saved`. Saved recipes that are gone or no longer public follow the real ones as stubs,
 * but only while no category, label, search or language filter is set (a stub has none).
 */
export function listLibrary(ctx: ServiceCtx, viewer: { id: string } | null, query: RecipeListQuery): Page<RecipeSummary | RecipeStub> {
  if (!viewer) {
    throw new CodedHttpException(401, "unauthorized", "Sign in first");
  }
  const own = eq(recipes.ownerId, viewer.id);
  const saved = and(eq(recipes.visibility, "public"), inArray(recipes.id, availableSavedIds(ctx, viewer.id)));
  const base = query.source === "own" ? own : query.source === "saved" ? saved : or(own, saved);
  const narrowed = narrowByQuery(ctx, viewer, query, base);
  const empty = { items: [], total: 0, page: query.page, pageSize: query.pageSize };
  if (!narrowed) {
    return empty;
  }
  const real = pageOf(ctx, viewer, query, narrowed);
  if (query.source === "own" || query.category || query.label || query.q || query.language) {
    return real;
  }
  const stubs = stubsFor(ctx, viewer.id).sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  const offset = (query.page - 1) * query.pageSize;
  const room = query.pageSize - real.items.length;
  const fromStubs = stubs.slice(Math.max(0, offset - real.total), Math.max(0, offset - real.total) + room);
  return { items: [...real.items, ...fromStubs], total: real.total + stubs.length, page: query.page, pageSize: query.pageSize };
}

/**
 * The whole library in one go, for the home list (`GET /library`): the viewer's own recipes, the household's
 * (Household and Public ones of its members) and the saved ones, all as summaries, plus the stubs of saved
 * recipes that are gone. The browser filters, searches and sorts, so nothing is paged or narrowed here.
 */
export function wholeLibrary(ctx: ServiceCtx, viewer: { id: string }): { recipes: RecipeSummary[]; stubs: RecipeStub[] } {
  const members = householdMembersOf(ctx.db, viewer.id);
  const readable = [
    eq(recipes.ownerId, viewer.id),
    and(eq(recipes.visibility, "public"), inArray(recipes.id, availableSavedIds(ctx, viewer.id))),
    members ? and(inArray(recipes.ownerId, members), inArray(recipes.visibility, ["household", "public"])) : undefined,
  ];
  const everything = { ...recipeListQuerySchema.parse({}), sort: "newest" as const, pageSize: Number.MAX_SAFE_INTEGER, page: 1 };
  const { items } = pageOf(ctx, viewer, everything, or(...readable));
  const ids = new Set(items.map((item) => item.id));
  const stubs = stubsFor(ctx, viewer.id).filter((stub) => !ids.has(stub.id));
  return { recipes: items, stubs };
}
