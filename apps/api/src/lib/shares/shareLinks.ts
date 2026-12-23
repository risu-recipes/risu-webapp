import type { CreatedShareLink, MyShareLink, ShareLink } from "@risu/shared/share";
import type { DbConfigCtx } from "../../context";
import type { RecipeRow, ShareLinkRow } from "../../db/schema";
import { randomBytes } from "node:crypto";
import { maxShareLinksPerRecipe } from "@risu/shared/share";
import { and, count, desc, eq, gt, isNull, or } from "drizzle-orm";
import { recipes, shareLinks, user as userTable } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { hashToken } from "../invites/invites";
import { assertCanEdit } from "../recipes/permissions";
import { readableRow } from "../recipes/recipeRows";

const dayMs = 24 * 60 * 60 * 1000;

const shareUrl = (ctx: DbConfigCtx, token: string) => `${ctx.config.server.public_url.replace(/\/$/, "")}/s/${token}`;

/**
 * Whether a list shows the links' addresses: they open the recipe on their own, so not to an API key that may only read
 * share links (a key that may write them can make a link anyway)
 */
export interface ShareLinkListOptions {
  showsUrls: boolean;
}

/** The link's address goes only to the person who made it */
function toShareLink(ctx: DbConfigCtx, viewer: { id: string }, row: ShareLinkRow, { showsUrls }: ShareLinkListOptions, now = new Date()): ShareLink {
  return {
    id: row.id,
    recipeId: row.recipeId,
    url: showsUrls && row.token !== null && row.createdBy === viewer.id ? shareUrl(ctx, row.token) : null,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    expired: row.expiresAt !== null && row.expiresAt <= now,
  };
}

/** The recipe row when the viewer owns it: 404 if they cannot read it, 403 if they can but it is not theirs */
function ownedRow(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string): RecipeRow {
  const row = readableRow(ctx, viewer, recipeId);
  assertCanEdit(viewer, row);
  return row;
}

/**
 * Any recipe of the owner can get a link, public ones too: it keeps working if the recipe turns private
 * later, and for a public one it is simply one more way in. At most `maxShareLinksPerRecipe` work at once.
 */
export function createShareLink(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string, input: { expiresInDays?: number }): CreatedShareLink {
  ownedRow(ctx, viewer, recipeId);
  const now = new Date();
  const isWorking = and(eq(shareLinks.recipeId, recipeId), isNull(shareLinks.revokedAt), or(isNull(shareLinks.expiresAt), gt(shareLinks.expiresAt, now)));
  const working = ctx.db.select({ value: count() }).from(shareLinks).where(isWorking).get()?.value ?? 0;
  if (working >= maxShareLinksPerRecipe) {
    throw new CodedHttpException(409, "share_link_limit", `A recipe can have at most ${maxShareLinksPerRecipe} working share links; revoke one first`);
  }
  const token = randomBytes(32).toString("base64url");
  const row = ctx.db
    .insert(shareLinks)
    .values({
      tokenHash: hashToken(token),
      token,
      recipeId,
      createdBy: viewer.id,
      createdAt: now,
      expiresAt: input.expiresInDays ? new Date(now.getTime() + input.expiresInDays * dayMs) : null,
    })
    .returning()
    .get();
  return { link: toShareLink(ctx, viewer, row, { showsUrls: true }, now), token, url: shareUrl(ctx, token) };
}

/** The recipe's links that are not revoked, newest first */
export function listShareLinks(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string, options: ShareLinkListOptions): ShareLink[] {
  ownedRow(ctx, viewer, recipeId);
  return ctx.db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.recipeId, recipeId), isNull(shareLinks.revokedAt)))
    .orderBy(desc(shareLinks.createdAt))
    .all()
    .map((row) => toShareLink(ctx, viewer, row, options));
}

/** All links of the user that are not revoked, with the recipe's title, for the settings page */
export function listMyShareLinks(ctx: DbConfigCtx, userId: string, options: ShareLinkListOptions): MyShareLink[] {
  return ctx.db
    .select({ link: shareLinks, title: recipes.title })
    .from(shareLinks)
    .innerJoin(recipes, eq(recipes.id, shareLinks.recipeId))
    .where(and(eq(shareLinks.createdBy, userId), isNull(shareLinks.revokedAt)))
    .orderBy(desc(shareLinks.createdAt))
    .all()
    .map(({ link, title }) => ({ ...toShareLink(ctx, { id: userId }, link, options), recipe: { id: link.recipeId, title } }));
}

/** Revoking twice is fine; a link that does not belong to the recipe is 404 */
export function revokeShareLink(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string, linkId: string): void {
  ownedRow(ctx, viewer, recipeId);
  const row = ctx.db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.id, linkId), eq(shareLinks.recipeId, recipeId)))
    .get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Share link not found");
  }
  if (!row.revokedAt) {
    ctx.db.update(shareLinks).set({ revokedAt: new Date(), token: null }).where(eq(shareLinks.id, linkId)).run();
  }
}

/** Moderation: every link of the recipe stops working */
export function revokeAllShareLinks(db: DbConfigCtx["db"], recipeId: string): void {
  db.update(shareLinks).set({ revokedAt: new Date(), token: null }).where(and(eq(shareLinks.recipeId, recipeId), isNull(shareLinks.revokedAt))).run();
}

/**
 * The recipe a token opens, or 404 for every reason alike (unknown, revoked, expired, recipe gone,
 * owner banned), so the answer reveals nothing. Whether public content is on does not matter.
 */
export function resolveShare(ctx: DbConfigCtx, token: string): RecipeRow {
  const found = ctx.db
    .select({ link: shareLinks, recipe: recipes, owner: userTable })
    .from(shareLinks)
    .innerJoin(recipes, eq(recipes.id, shareLinks.recipeId))
    .innerJoin(userTable, eq(userTable.id, recipes.ownerId))
    .where(eq(shareLinks.tokenHash, hashToken(token)))
    .get();
  const now = new Date();
  if (!found || found.link.revokedAt || (found.link.expiresAt && found.link.expiresAt <= now) || isBanned(found.owner, now)) {
    throw new CodedHttpException(404, "not_found", "This link does not work");
  }
  return found.recipe;
}
