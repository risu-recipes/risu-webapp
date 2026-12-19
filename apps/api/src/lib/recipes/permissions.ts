import type { AppContext } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { AuthUser } from "../auth/types";
import { eq } from "drizzle-orm";
import { householdMembers, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { assertActiveUser, isBanned } from "../auth/permissions";
import { CodedHttpException } from "../http/errors";
import { readSettings } from "../instance/settings";

type Ctx = Pick<AppContext, "db" | "config">;
type Access = Pick<RecipeRow, "ownerId" | "visibility">;

/** The signed-in user, or null for a visitor */
export type Viewer = Pick<AuthUser, "id"> | null;

/** Who is asking: null for visitors, 403 for banned users */
export function viewerOf(c: { get: (key: "user") => AuthUser | null }): Viewer {
  const user = c.get("user");
  return user ? assertActiveUser(user) : null;
}

/** Takes a transaction as well as the database */
export function householdIdOf(db: Pick<Ctx["db"], "select">, userId: string): string | null {
  const row = db.select({ householdId: householdMembers.householdId }).from(householdMembers).where(eq(householdMembers.userId, userId)).get();
  return row?.householdId ?? null;
}

/**
 * The one place that decides who may read a recipe: the owner; members of the owner's household for
 * Household recipes; anyone for Public ones, visitors only while the admin allows public content, unless the
 * owner is banned (the "deleted user" placeholder, banned so it cannot sign in, counts as active).
 * Admins get no extra access: their screens show counts only.
 *
 * Returns a check for many recipes: the viewer's household, the setting and each owner are looked up once.
 */
export function readerFor(ctx: Ctx, viewer: Viewer): (recipe: Access) => boolean {
  let publicContent: boolean | undefined;
  const households = new Map<string, string | null>();
  const active = new Map<string, boolean>();
  const householdOf = (userId: string) => {
    if (!households.has(userId)) {
      households.set(userId, householdIdOf(ctx.db, userId));
    }
    return households.get(userId)!;
  };
  const isActive = (ownerId: string) => {
    if (!active.has(ownerId)) {
      const owner = ctx.db.select({ banned: userTable.banned, banExpires: userTable.banExpires }).from(userTable).where(eq(userTable.id, ownerId)).get();
      active.set(ownerId, ownerId === deletedUserId || (owner !== undefined && !isBanned(owner)));
    }
    return active.get(ownerId)!;
  };
  return (recipe) => {
    if (viewer?.id === recipe.ownerId) {
      return true;
    }
    if (recipe.visibility === "public") {
      return (viewer !== null || (publicContent ??= readSettings(ctx).publicContent)) && isActive(recipe.ownerId);
    }
    if (!viewer || recipe.visibility !== "household") {
      return false;
    }
    const household = householdOf(recipe.ownerId);
    return household !== null && household === householdOf(viewer.id);
  };
}

export function canRead(ctx: Ctx, viewer: Viewer, recipe: Access): boolean {
  return readerFor(ctx, viewer)(recipe);
}

export function canEdit(viewer: Viewer, recipe: Access): boolean {
  return viewer !== null && viewer.id === recipe.ownerId;
}

export const canDelete = canEdit;

/**
 * Whether the viewer may put their personal labels on the recipe: their own, one they have saved
 * (`saved`, which the caller looks up) or a Household recipe of their household. The recipe is already known to be
 * readable, so for a Household recipe that means the viewer is in the owner's household.
 */
export function canLabel(viewer: Viewer, recipe: Access, saved = false): boolean {
  return viewer !== null && (viewer.id === recipe.ownerId || saved || recipe.visibility === "household");
}

/** 404 for what the viewer may not read, so the answer does not reveal that it exists */
export function assertCanRead(ctx: Ctx, viewer: Viewer, recipe: Access | undefined): asserts recipe is Access {
  if (!recipe || !canRead(ctx, viewer, recipe)) {
    throw new CodedHttpException(404, "not_found", "Recipe not found");
  }
}

/** For recipes the viewer can read: 403 unless they own it */
export function assertCanEdit(viewer: Viewer, recipe: Access): void {
  if (!canEdit(viewer, recipe)) {
    throw new CodedHttpException(403, "forbidden", "Only the owner can change this recipe");
  }
}

/** For recipes the viewer can read: 403 unless they may label it (see `canLabel`) */
export function assertCanLabel(viewer: Viewer, recipe: Access, saved = false): void {
  if (!canLabel(viewer, recipe, saved)) {
    throw new CodedHttpException(403, "forbidden", "You can only label your own, your saved and your household's recipes");
  }
}
