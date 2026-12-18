import type { profileQuerySchema, UserProfile } from "@risu/shared/user";
import type { z } from "zod";
import type { AppContext } from "../../context";
import type { Viewer } from "../recipes/permissions";
import { isOwnAvatarUrl } from "@risu/shared/image";
import { normalizeUsername } from "@risu/shared/username";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { isBanned } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { listRecipes } from "../recipes/recipes";

type Ctx = Pick<AppContext, "db" | "config" | "images" | "live" | "mailer" | "webhooks" | "log">;

/**
 * The public profile of a user. Visitors see it only while the admin allows public content (`listRecipes` decides);
 * the placeholder for deleted users, banned users and unknown ids or usernames are all 404.
 */
export function getUserProfile(ctx: Ctx, viewer: Viewer, userId: string, query: z.output<typeof profileQuerySchema>): UserProfile {
  return profileOf(ctx, viewer, ctx.db.select().from(userTable).where(eq(userTable.id, userId)).get(), query);
}

/** The same by username, in any case: `/u/:username` in the web */
export function getUserProfileByUsername(ctx: Ctx, viewer: Viewer, username: string, query: z.output<typeof profileQuerySchema>): UserProfile {
  return profileOf(ctx, viewer, ctx.db.select().from(userTable).where(eq(userTable.username, normalizeUsername(username))).get(), query);
}

function profileOf(ctx: Ctx, viewer: Viewer, row: typeof userTable.$inferSelect | undefined, query: z.output<typeof profileQuerySchema>): UserProfile {
  if (!row || row.id === deletedUserId || isBanned(row)) {
    throw new CodedHttpException(404, "not_found", "User not found");
  }
  const recipes = listRecipes(ctx, viewer, { ...query, scope: "public" }, { ownerId: row.id });
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName || row.name,
    avatarUrl: isOwnAvatarUrl(row.image) ? row.image : null,
    bio: row.bio,
    memberSince: row.createdAt.toISOString(),
    publicRecipeCount: recipes.total,
    recipes,
  };
}
