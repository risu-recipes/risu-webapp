import type { PeerRecipe } from "@risu/shared/peer";
import type { RecipeSource, SourceKind } from "@risu/shared/source";
import type { SQL } from "drizzle-orm";
import type { DbConfigCtx, DbCtx } from "../../context";
import type { RecipeSourceRow } from "../../db/schema";
import { createHash } from "node:crypto";
import { addressSourceKey, theMealDbKey } from "@risu/shared/source";
import { asc, eq, sql } from "drizzle-orm";
import { peerRecipes, peers, recipeSources, sourceRecipes } from "../../db/schema";
import { decrypt, encrypt } from "../crypto/encryption";
import { CodedHttpException } from "../http/errors";
import { fileAddressOf } from "./addressSource";

/** Discover and copies of recipes see only these */
export function shownSources({ db }: DbCtx): RecipeSource[] {
  return db
    .select({ key: recipeSources.key, name: sql<string>`coalesce(${peers.name}, '')` })
    .from(recipeSources)
    .innerJoin(peers, eq(peers.key, recipeSources.key))
    .where(eq(recipeSources.isShown, true))
    .orderBy(asc(recipeSources.createdAt), asc(recipeSources.key))
    .all();
}

export const findSource = ({ db }: DbCtx, key: string): RecipeSourceRow | undefined => db.select().from(recipeSources).where(eq(recipeSources.key, key)).get();

export function sourceOrThrow(ctx: DbCtx, key: string): RecipeSourceRow {
  const source = findSource(ctx, key);
  if (!source) throw new CodedHttpException(404, "not_found", "Source not found");
  return source;
}

/** Stays the same when a source is removed and added again, so copies still know their original */
export function keyOfSource(kind: SourceKind, address: string | null): string {
  return kind === "themealdb" ? theMealDbKey : addressSourceKey(createHash("sha256").update(fileAddressOf(address!)).digest("hex").slice(0, 24));
}

/** Null for no key */
export const encryptApiKey = ({ config }: Pick<DbConfigCtx, "config">, apiKey: string): string | null => (apiKey ? encrypt(config.auth.secret, "source-api-key", apiKey) : null);

/** Empty without one, or when the auth secret changed since */
export const apiKeyOf = ({ config }: Pick<DbConfigCtx, "config">, { apiKeyCipher }: Pick<RecipeSourceRow, "apiKeyCipher">): string => (apiKeyCipher && decrypt(config.auth.secret, "source-api-key", apiKeyCipher)) || "";

function ingredientsWhere({ db }: DbCtx, where: SQL) {
  const columns = { key: peerRecipes.peerKey, language: peerRecipes.language, ingredientCategories: sql<PeerRecipe["ingredientCategories"]>`${sourceRecipes.recipe} -> '$.ingredientCategories'`.mapWith(JSON.parse) };
  return db.select(columns).from(sourceRecipes).innerJoin(peerRecipes, eq(peerRecipes.id, sourceRecipes.id)).innerJoin(recipeSources, eq(recipeSources.key, peerRecipes.peerKey)).where(where).all();
}

/** Language and ingredients of every recipe */
export const sourceRecipesOf = (ctx: DbCtx, key: string) => ingredientsWhere(ctx, eq(recipeSources.key, key));
export const shownSourceRecipes = (ctx: DbCtx) => ingredientsWhere(ctx, eq(recipeSources.isShown, true));
