import type { CreatedShareLink, MyShareLink, ShareLink } from "@risu/shared/share";
import type { DbConfigCtx } from "../../context";
import type { Db } from "../../db/connection";
import type { RecipeRow, ShareLinkRow } from "../../db/schema";
import { daysFrom } from "@risu/shared/calendarDate";
import { maxShareLinksPerRecipe } from "@risu/shared/share";
import { and, count, desc, eq, gt, isNull, or } from "drizzle-orm";
import { recipes, shareLinks, user as userTable } from "../../db/schema";
import { isBanned } from "../auth/permissions";
import { appUrl } from "../config/appUrl";
import { hashToken, newToken } from "../crypto/tokens";
import { CodedHttpException } from "../http/errors";
import { editableRow } from "../recipes/recipeRows";

const shareUrl = (ctx: DbConfigCtx, token: string) => appUrl(ctx.config, `/s/${token}`);

/** URLs open the recipe on their own, so read-only API keys do not get them */
export interface ShareLinkListOptions {
  showsUrls: boolean;
}

/** Only the person who made the link gets its URL. Only revoked links have no token, and no list shows those */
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

/** Public recipes too: the link keeps working if they turn private */
export function createShareLink(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string, input: { expiresInDays?: number }): CreatedShareLink {
  editableRow(ctx, viewer, recipeId);
  const now = new Date();
  const isWorking = and(eq(shareLinks.recipeId, recipeId), isNull(shareLinks.revokedAt), or(isNull(shareLinks.expiresAt), gt(shareLinks.expiresAt, now)));
  const working = ctx.db.select({ value: count() }).from(shareLinks).where(isWorking).get()?.value ?? 0;
  if (working >= maxShareLinksPerRecipe) {
    throw new CodedHttpException(409, "share_link_limit", `A recipe can have at most ${maxShareLinksPerRecipe} working share links; revoke one first`);
  }
  const token = newToken();
  const row = ctx.db
    .insert(shareLinks)
    .values({
      tokenHash: hashToken(token),
      token,
      recipeId,
      createdBy: viewer.id,
      createdAt: now,
      expiresAt: input.expiresInDays ? daysFrom(now, input.expiresInDays) : null,
    })
    .returning()
    .get();
  return { link: toShareLink(ctx, viewer, row, { showsUrls: true }, now), token, url: shareUrl(ctx, token) };
}

/** Unrevoked, newest first */
export function listShareLinks(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string, options: ShareLinkListOptions): ShareLink[] {
  editableRow(ctx, viewer, recipeId);
  return ctx.db
    .select()
    .from(shareLinks)
    .where(and(eq(shareLinks.recipeId, recipeId), isNull(shareLinks.revokedAt)))
    .orderBy(desc(shareLinks.createdAt))
    .all()
    .map((row) => toShareLink(ctx, viewer, row, options));
}

/** Unrevoked only */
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

/** Idempotent; 404 for another recipe's link */
export function revokeShareLink(ctx: DbConfigCtx, viewer: { id: string }, recipeId: string, linkId: string): void {
  editableRow(ctx, viewer, recipeId);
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

/** For moderation */
export function revokeAllShareLinks(db: Db, recipeId: string): void {
  db.update(shareLinks).set({ revokedAt: new Date(), token: null }).where(and(eq(shareLinks.recipeId, recipeId), isNull(shareLinks.revokedAt))).run();
}

/** 404 for every reason alike, revealing nothing. Ignores the public content setting. */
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
