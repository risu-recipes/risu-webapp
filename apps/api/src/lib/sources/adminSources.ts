import type { AdminSource, CreateSourceInput, SourcePreview, UpdateSourceInput } from "@risu/shared/source";
import type { DbCtx, ServiceCtx } from "../../context";
import type { RecipeSourceRow } from "../../db/schema";
import type { FoundRecipe } from "./foundRecipe";
import { asc, count, desc, eq } from "drizzle-orm";
import { peerRecipes, peers, recipeSources } from "../../db/schema";
import { unmatchedNamesIn } from "../foods/unmatched";
import { CodedHttpException } from "../http/errors";
import { SourceError } from "./sourceError";
import { encryptApiKey, findSource, keyOfSource, sourceOrThrow } from "./sources";

function languagesIn({ db }: DbCtx, key: string) {
  return db.select({ language: peerRecipes.language, recipes: count() }).from(peerRecipes).where(eq(peerRecipes.peerKey, key)).groupBy(peerRecipes.language).orderBy(desc(count()), asc(peerRecipes.language)).all();
}

export function toAdminSource(ctx: ServiceCtx, row: RecipeSourceRow): AdminSource {
  const { key, kind, address, isShown, problem } = row;
  const peer = ctx.db.select().from(peers).where(eq(peers.key, key)).get();
  const languages = languagesIn(ctx, key);
  return {
    key,
    name: peer?.name ?? "",
    kind,
    address,
    isShown,
    hasApiKey: row.apiKeyCipher !== null,
    recipeCount: languages.reduce((sum, { recipes }) => sum + recipes, 0),
    languages: languages.map(({ language }) => language),
    unmatchedCount: unmatchedNamesIn(ctx, key),
    updatedAt: peer?.syncedAt?.toISOString() ?? null,
    isUpdating: ctx.sources.isUpdating(key),
    problem,
  };
}

export function adminSources(ctx: ServiceCtx): AdminSource[] {
  return ctx.db.select().from(recipeSources).orderBy(asc(recipeSources.createdAt), asc(recipeSources.key)).all().map((row) => toAdminSource(ctx, row));
}

function languagesOf(recipes: FoundRecipe[]): string[] {
  const counts = new Map<string, number>();
  for (const { recipe } of recipes) counts.set(recipe.language, (counts.get(recipe.language) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([language]) => language);
}

/** Throws SourceError */
export async function previewSource(ctx: ServiceCtx, { address, apiKey }: { address: string; apiKey: string }): Promise<SourcePreview> {
  const { name, recipes } = await ctx.sources.read({ kind: "address", address }, apiKey);
  return {
    name,
    recipeCount: recipes.length,
    languages: languagesOf(recipes),
    hasTimes: recipes.some(({ recipe }) => recipe.prepTime + recipe.cookingTime > 0),
    hasServings: recipes.some(({ recipe }) => recipe.amountsTo.amount > 0),
  };
}

/** Its recipes are read before it is added: one that does not work never gets on the list. Throws SourceError */
export async function createSource(ctx: ServiceCtx, input: CreateSourceInput): Promise<AdminSource> {
  const { kind, apiKey } = input;
  const address = input.kind === "address" ? input.address : null;
  const key = keyOfSource(kind, address);
  const assertNew = () => {
    if (findSource(ctx, key)) throw new CodedHttpException(409, "source_exists", "This source was already added");
  };
  assertNew();
  const found = await ctx.sources.read({ kind, address }, apiKey);
  // Two admins may have added it at the same time
  assertNew();
  ctx.db.transaction((tx) => {
    tx.insert(peers).values({ key, name: found.name }).run();
    tx.insert(recipeSources).values({ key, kind, address, apiKeyCipher: encryptApiKey(ctx, apiKey) }).run();
  });
  await ctx.sources.store(key, found);
  ctx.log.info("sources", "Added a recipe source", { source: key, recipes: found.recipes.length });
  return toAdminSource(ctx, sourceOrThrow(ctx, key));
}

/** A new key is tried in the background, once the source is shown; its trouble shows as `problem` */
export function updateSource(ctx: ServiceCtx, key: string, { isShown, apiKey }: UpdateSourceInput): AdminSource {
  const source = sourceOrThrow(ctx, key);
  if (source.kind === "themealdb" && apiKey === "") throw new SourceError("source_key_refused");
  const changes = { ...(isShown !== undefined && { isShown }), ...(apiKey !== undefined && { apiKeyCipher: encryptApiKey(ctx, apiKey), triedAt: null }) };
  const changed = Object.keys(changes).length === 0 ? source : ctx.db.update(recipeSources).set(changes).where(eq(recipeSources.key, key)).returning().get();
  if (changed.isShown && ctx.sources.isDue(changed)) void ctx.sources.updateSoon(key);
  return toAdminSource(ctx, changed);
}

/** Copies people saved stay */
export function removeSource(ctx: ServiceCtx, key: string): void {
  sourceOrThrow(ctx, key);
  ctx.db.delete(peers).where(eq(peers.key, key)).run();
  ctx.log.info("sources", "Removed a recipe source", { source: key });
}
