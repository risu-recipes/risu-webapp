import type { profileQuerySchema, UserProfile } from "@risu/shared/user";
import type { z } from "zod";
import type { ServiceCtx } from "../../context";
import type { Viewer } from "../auth/permissions";
import { shownName } from "@risu/shared/user";
import { normalizeUsername } from "@risu/shared/username";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/account/deletedUser";
import { isBanned } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { assertCanBrowse } from "../instance/access";
import { listRecipes } from "../recipes/recipeList";
import { publicAvatarOf } from "./owners";

/** Without public content visitors get 401 for every name (no probing); deleted, banned and unknown are 404. */
export function getUserProfile(ctx: ServiceCtx, viewer: Viewer, userId: string, query: z.output<typeof profileQuerySchema>): UserProfile {
  return profileOf(ctx, viewer, ctx.db.select().from(userTable).where(eq(userTable.id, userId)).get(), query);
}

/** Any case; used by `/u/:username` */
export function getUserProfileByUsername(ctx: ServiceCtx, viewer: Viewer, username: string, query: z.output<typeof profileQuerySchema>): UserProfile {
  return profileOf(ctx, viewer, ctx.db.select().from(userTable).where(eq(userTable.username, normalizeUsername(username))).get(), query);
}

function profileOf(ctx: ServiceCtx, viewer: Viewer, row: typeof userTable.$inferSelect | undefined, query: z.output<typeof profileQuerySchema>): UserProfile {
  assertCanBrowse(ctx, viewer);
  if (!row || row.id === deletedUserId || isBanned(row)) {
    throw new CodedHttpException(404, "not_found", "User not found");
  }
  const recipes = listRecipes(ctx, viewer, { ...query, scope: "public" }, { ownerId: row.id });
  return {
    id: row.id,
    username: row.username,
    displayName: shownName(row),
    avatarUrl: publicAvatarOf(row.image),
    bio: row.bio,
    memberSince: row.createdAt.toISOString(),
    publicRecipeCount: recipes.total,
    recipes,
  };
}
