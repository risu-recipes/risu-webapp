import type { RecipeOwner, RecipeStub, RecipeVisibility, SavedRecipe } from "@risu/shared/recipe";
import type { AppContext } from "../../context";
import type { RecipeRow, SavedRecipeRow } from "../../db/schema";
import { userTopic } from "@risu/shared/live";
import { and, asc, desc, eq, gt, inArray, isNull } from "drizzle-orm";
import { publicRequests, recipes, savedRecipes, user as userTable } from "../../db/schema";
import { deletedUserId } from "../auth/deletedUser";
import { CodedHttpException, RateLimitedException } from "../http/errors";
import { notify } from "../notifications/notify";
import { ownerColumns, ownerOrFallback } from "../users/owners";
import { readerFor } from "./permissions";
import { setUserRecipeLabels } from "./recipeLinks";
import { findRecipeRow, readableRow } from "./recipeRows";

type Ctx = Pick<AppContext, "db" | "config" | "live" | "mailer" | "log">;
type Db = Ctx["db"];

const weekMs = 7 * 24 * 60 * 60 * 1000;

/** Which of the recipes the user has saved, in one query */
export function savedIdsOf(db: Db, userId: string | undefined, recipeIds: string[]): Set<string> {
  if (!userId || recipeIds.length === 0) {
    return new Set();
  }
  return new Set(db.select({ id: savedRecipes.recipeId }).from(savedRecipes).where(and(eq(savedRecipes.userId, userId), inArray(savedRecipes.recipeId, recipeIds))).all().map((row) => row.id));
}

export function hasSaved(db: Db, userId: string, recipeId: string): boolean {
  return savedIdsOf(db, userId, [recipeId]).has(recipeId);
}

function displayNameOf(user: { name: string; displayName: string | null }): string {
  return user.displayName || user.name;
}

function publishSavedChanged(ctx: Ctx, userId: string, recipeId: string): void {
  ctx.live.hub.publish(userTopic(userId), "changed", { resource: "recipe", id: recipeId });
}

/** Only someone else's public recipe can be saved: 404 when the viewer cannot read it, 400 otherwise */
export function saveRecipe(ctx: Ctx, viewer: { id: string }, recipeId: string): void {
  const row = readableRow(ctx, viewer, recipeId);
  if (row.ownerId === viewer.id) {
    throw new CodedHttpException(400, "validation_failed", "You cannot save your own recipe");
  }
  if (row.visibility !== "public") {
    throw new CodedHttpException(400, "validation_failed", "Only public recipes can be saved");
  }
  const owner = ctx.db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, row.ownerId)).get()!;
  const snapshot = { ownerId: row.ownerId, title: row.title, ownerName: displayNameOf(owner) };
  ctx.db.insert(savedRecipes).values({ userId: viewer.id, recipeId, ...snapshot }).onConflictDoUpdate({ target: [savedRecipes.userId, savedRecipes.recipeId], set: snapshot }).run();
  publishSavedChanged(ctx, viewer.id, recipeId);
}

/** Idempotent; also removes entries of recipes that are gone, and the labels the user had put on the recipe */
export function unsaveRecipe(ctx: Ctx, viewer: { id: string }, recipeId: string): void {
  const isOwner = findRecipeRow(ctx.db, recipeId)?.ownerId === viewer.id;
  ctx.db.transaction((tx) => {
    tx.delete(savedRecipes).where(and(eq(savedRecipes.userId, viewer.id), eq(savedRecipes.recipeId, recipeId))).run();
    if (!isOwner) {
      setUserRecipeLabels(tx, viewer.id, recipeId, []);
    }
  });
  publishSavedChanged(ctx, viewer.id, recipeId);
}

/**
 * Keeps the title that saved entries show once the recipe is gone or private. Only when savers can see the
 * new title: a rename in the save that makes the recipe private stays the owner's.
 */
export function refreshSavedTitle(db: Db, recipeId: string, title: string, visibility: RecipeVisibility): void {
  if (visibility !== "public") {
    return;
  }
  db.update(savedRecipes).set({ title }).where(eq(savedRecipes.recipeId, recipeId)).run();
}

/** The recipes are being deleted: their saved entries remember it, so nobody is offered to ask for them back */
export function markSavedRecipesDeleted(db: Pick<Db, "update">, recipeIds: string[], now = new Date()): void {
  if (recipeIds.length > 0) {
    db.update(savedRecipes).set({ recipeDeletedAt: now }).where(and(inArray(savedRecipes.recipeId, recipeIds), isNull(savedRecipes.recipeDeletedAt))).run();
  }
}

/** The user ids that have saved the recipe, so their devices reload when it changes */
export function saversOf(db: Db, recipeId: string): string[] {
  return db.select({ userId: savedRecipes.userId }).from(savedRecipes).where(eq(savedRecipes.recipeId, recipeId)).all().map((row) => row.userId);
}

/** The recipes that saved entries still lead to and the user can open, by id, in two queries */
function availableRows(ctx: Ctx, userId: string, entries: SavedRecipeRow[]): Map<string, RecipeRow> {
  if (entries.length === 0) {
    return new Map();
  }
  const canRead = readerFor(ctx, { id: userId });
  const rows = ctx.db.select().from(recipes).where(inArray(recipes.id, entries.map((entry) => entry.recipeId))).all();
  return new Map(rows.filter((row) => row.visibility === "public" && row.ownerId !== userId && canRead(row)).map((row) => [row.id, row]));
}

/** The owner of each entry as others see them (see `ownerOf`), in one query */
function ownersOfEntries(db: Db, entries: SavedRecipeRow[]): (entry: SavedRecipeRow) => RecipeOwner {
  const ids = [...new Set(entries.map((entry) => entry.ownerId))];
  const rows = new Map((ids.length === 0 ? [] : db.select(ownerColumns).from(userTable).where(inArray(userTable.id, ids)).all()).map((row) => [row.id, row]));
  return (entry) => ownerOrFallback(rows.get(entry.ownerId), entry.ownerId, entry.ownerName);
}

function entriesOf(db: Db, userId: string): SavedRecipeRow[] {
  return db.select().from(savedRecipes).where(eq(savedRecipes.userId, userId)).orderBy(desc(savedRecipes.savedAt), asc(savedRecipes.recipeId)).all();
}

export function listSaved(ctx: Ctx, userId: string): SavedRecipe[] {
  const requests = new Map<string, Date>();
  for (const request of ctx.db.select().from(publicRequests).where(eq(publicRequests.userId, userId)).orderBy(asc(publicRequests.requestedAt)).all()) {
    requests.set(request.recipeId, request.requestedAt);
  }
  const entries = entriesOf(ctx.db, userId);
  const available = availableRows(ctx, userId, entries);
  const ownerOfEntry = ownersOfEntries(ctx.db, entries);
  const hiddenIds = entries.filter((entry) => !available.has(entry.recipeId)).map((entry) => entry.recipeId);
  // Still public but not open to the viewer: hidden while its owner is suspended, so a request would change nothing
  const stillPublic = new Set(
    hiddenIds.length === 0 ? [] : ctx.db.select({ id: recipes.id }).from(recipes).where(and(inArray(recipes.id, hiddenIds), eq(recipes.visibility, "public"))).all().map((row) => row.id)
  );
  return entries.map((entry) => {
    const live = available.get(entry.recipeId) ?? null;
    return {
      recipeId: entry.recipeId,
      title: live?.title ?? entry.title,
      owner: ownerOfEntry(entry),
      available: live !== null,
      savedAt: entry.savedAt.toISOString(),
      requestedAt: requests.get(entry.recipeId)?.toISOString() ?? null,
      deletedAt: entry.recipeDeletedAt?.toISOString() ?? null,
      askable: live === null && !entry.recipeDeletedAt && entry.ownerId !== deletedUserId && !stillPublic.has(entry.recipeId),
    };
  });
}

/** Ids of the recipes the user saved that they can still open */
export function availableSavedIds(ctx: Ctx, userId: string): string[] {
  const entries = entriesOf(ctx.db, userId);
  const available = availableRows(ctx, userId, entries);
  return entries.filter((entry) => available.has(entry.recipeId)).map((entry) => entry.recipeId);
}

/** Saved entries that no longer lead to a recipe, newest first */
export function stubsFor(ctx: Ctx, userId: string): RecipeStub[] {
  const entries = entriesOf(ctx.db, userId);
  const available = availableRows(ctx, userId, entries);
  const ownerOfEntry = ownersOfEntries(ctx.db, entries);
  return entries
    .filter((entry) => !available.has(entry.recipeId))
    .map((entry) => ({
      id: entry.recipeId,
      title: entry.title,
      owner: ownerOfEntry(entry),
      available: false as const,
      savedAt: entry.savedAt.toISOString(),
      deletedAt: entry.recipeDeletedAt?.toISOString() ?? null,
    }));
}

/** The owner hears who would like their recipe public again */
function notifyPublicRequest(ctx: Ctx, request: { requesterId: string; ownerId: string; recipeId: string; title: string }): void {
  const requester = ctx.db.select({ name: userTable.name, displayName: userTable.displayName }).from(userTable).where(eq(userTable.id, request.requesterId)).get();
  notify(ctx, [request.ownerId], "public_request", { recipeId: request.recipeId, title: request.title, requesterName: requester ? displayNameOf(requester) : "" });
}

/**
 * The viewer asks the owner of a saved recipe that is no longer available to make it public again.
 * One request per recipe per week: 429 `rate_limited` after that.
 */
export function requestPublic(ctx: Ctx, viewer: { id: string }, recipeId: string, now = new Date()): { requestedAt: string } {
  const entry = ctx.db.select().from(savedRecipes).where(and(eq(savedRecipes.userId, viewer.id), eq(savedRecipes.recipeId, recipeId))).get();
  const recipe = findRecipeRow(ctx.db, recipeId);
  // A deleted recipe cannot come back, so there is nothing to ask for
  if (!entry || entry.recipeDeletedAt || !recipe) {
    throw new CodedHttpException(404, "not_found", "Saved recipe not found");
  }
  if (availableRows(ctx, viewer.id, [entry]).size > 0) {
    throw new CodedHttpException(409, "conflict", "This recipe is still available");
  }
  // Still public, only hidden while its owner is suspended: making it public changes nothing
  if (recipe.visibility === "public") {
    throw new CodedHttpException(409, "conflict", "This recipe is public; it is hidden while its owner's account is suspended");
  }
  const recent = ctx.db
    .select({ requestedAt: publicRequests.requestedAt })
    .from(publicRequests)
    .where(and(eq(publicRequests.userId, viewer.id), eq(publicRequests.recipeId, recipeId), gt(publicRequests.requestedAt, new Date(now.getTime() - weekMs))))
    .orderBy(desc(publicRequests.requestedAt))
    .get();
  if (recent) {
    throw new RateLimitedException((recent.requestedAt.getTime() + weekMs - now.getTime()) / 1000, "You can ask once a week per recipe");
  }
  // Nobody to ask once the owner's account is gone
  const row = ctx.db.insert(publicRequests).values({ userId: viewer.id, recipeId, ownerId: entry.ownerId, requestedAt: now }).returning().get();
  if (entry.ownerId !== deletedUserId) {
    notifyPublicRequest(ctx, { requesterId: viewer.id, ownerId: entry.ownerId, recipeId, title: entry.title });
  }
  return { requestedAt: row.requestedAt.toISOString() };
}

/** Account deletion: what saved entries and copies of the user's recipes show as owner afterwards */
export function anonymizeOwner(db: Db, userId: string): void {
  const gone = { ownerId: deletedUserId, ownerName: "Deleted user" };
  db.update(savedRecipes).set(gone).where(eq(savedRecipes.ownerId, userId)).run();
  db.update(recipes).set({ basedOnOwnerId: deletedUserId, basedOnOwnerName: "Deleted user" }).where(eq(recipes.basedOnOwnerId, userId)).run();
}
