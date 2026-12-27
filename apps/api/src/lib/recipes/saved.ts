import type { RecipeOwner, RecipeStub, RecipeVisibility, SavedRecipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { Db, Writer } from "../../db/connection";
import type { SavedRecipeRow } from "../../db/schema";
import type { RecipeHead } from "./recipeRows";
import { dayMs, daysFrom } from "@risu/shared/calendarDate";
import { publicRequestDays } from "@risu/shared/recipe";
import { deletedUserName } from "@risu/shared/user";
import { and, asc, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { publicRequests, recipes, savedRecipes, userRecipeLabels } from "../../db/schema";
import { deletedUserId } from "../auth/account/deletedUser";
import { CodedHttpException, RateLimitedException } from "../http/errors";
import { tellDevices } from "../live/tellDevices";
import { notify } from "../notifications/notify";
import { readerFor } from "../permissions/reader";
import { ownerOrFallback, ownersById, shownNameOf } from "../users/owners";
import { canLabel } from "./permissions";
import { findRecipeRow, readableRow, recipeHeadsById, recipeRowsById } from "./recipeRows";

const requestPauseMs = publicRequestDays * dayMs;

export function savedIdsOf(db: Db, userId: string | undefined, recipeIds: string[]): Set<string> {
  if (!userId || recipeIds.length === 0) {
    return new Set();
  }
  return new Set(db.select({ id: savedRecipes.recipeId }).from(savedRecipes).where(and(eq(savedRecipes.userId, userId), inArray(savedRecipes.recipeId, recipeIds))).all().map((row) => row.id));
}

export function hasSaved(db: Db, userId: string, recipeId: string): boolean {
  return savedIdsOf(db, userId, [recipeId]).has(recipeId);
}

function publishSavedChanged(ctx: ServiceCtx, userId: string, recipeId: string): void {
  tellDevices(ctx, { userIds: [userId] }, { resource: "recipe", id: recipeId });
}

/** Only others' public recipes: 404 if unreadable, else 400 */
export function saveRecipe(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): void {
  const row = readableRow(ctx, viewer, recipeId);
  if (row.ownerId === viewer.id) {
    throw new CodedHttpException(400, "validation_failed", "You cannot save your own recipe");
  }
  if (row.visibility !== "public") {
    throw new CodedHttpException(400, "validation_failed", "Only public recipes can be saved");
  }
  const snapshot = { ownerId: row.ownerId, title: row.title, ownerName: shownNameOf(ctx.db, row.ownerId) };
  ctx.db.insert(savedRecipes).values({ userId: viewer.id, recipeId, ...snapshot }).onConflictDoUpdate({ target: [savedRecipes.userId, savedRecipes.recipeId], set: snapshot }).run();
  publishSavedChanged(ctx, viewer.id, recipeId);
}

/** Idempotent; also works for recipes that are gone, and removes the labels the user had put on the recipe */
export function unsaveRecipe(ctx: ServiceCtx, viewer: { id: string }, recipeId: string): void {
  ctx.db.transaction((tx) => removeSavedEntries(ctx, tx, viewer, [recipeId]));
  publishSavedChanged(ctx, viewer.id, recipeId);
}

/** Also removes the user's labels, except on recipes they may label without saving them */
export function removeSavedEntries(ctx: ServiceCtx, tx: Writer, viewer: { id: string }, recipeIds: string[]): void {
  const mayRead = readerFor(ctx, viewer);
  const rows = recipeRowsById(ctx.db, recipeIds);
  const unlabelled = recipeIds.filter((id) => {
    const row = rows.get(id);
    return !row || !mayRead(row) || !canLabel(viewer, row);
  });
  tx.delete(savedRecipes).where(and(eq(savedRecipes.userId, viewer.id), inArray(savedRecipes.recipeId, recipeIds))).run();
  tx.delete(userRecipeLabels).where(and(eq(userRecipeLabels.userId, viewer.id), inArray(userRecipeLabels.recipeId, unlabelled))).run();
}

/** Title shown once gone or private. Only updated while savers can see it, so private renames do not leak. */
export function refreshSavedTitle(db: Db, recipeId: string, title: string, visibility: RecipeVisibility): void {
  if (visibility !== "public") {
    return;
  }
  db.update(savedRecipes).set({ title }).where(eq(savedRecipes.recipeId, recipeId)).run();
}

export function refreshSavedTitles(db: Writer, recipeIds: string[]): void {
  db.update(savedRecipes)
    .set({ title: sql`(select ${recipes.title} from ${recipes} where ${recipes.id} = ${savedRecipes.recipeId})` })
    .where(inArray(savedRecipes.recipeId, recipeIds))
    .run();
}

/** So nobody is offered to ask for deleted recipes back */
export function markSavedRecipesDeleted(db: Writer, recipeIds: string[], now = new Date()): void {
  db.update(savedRecipes).set({ recipeDeletedAt: now }).where(and(inArray(savedRecipes.recipeId, recipeIds), isNull(savedRecipes.recipeDeletedAt))).run();
}

export function saversOf(db: Db, recipeId: string): string[] {
  return db.select({ userId: savedRecipes.userId }).from(savedRecipes).where(eq(savedRecipes.recipeId, recipeId)).all().map((row) => row.userId);
}

/** The ids each person has saved, by person */
export function saversOfRecipes(db: Db, recipeIds: string[]): Map<string, string[]> {
  const savers = new Map<string, string[]>();
  for (const { userId, recipeId } of db.select({ userId: savedRecipes.userId, recipeId: savedRecipes.recipeId }).from(savedRecipes).where(inArray(savedRecipes.recipeId, recipeIds)).all()) {
    savers.set(userId, [...(savers.get(userId) ?? []), recipeId]);
  }
  return savers;
}

function availableRows(ctx: ServiceCtx, userId: string, entries: SavedRecipeRow[]): Map<string, RecipeHead> {
  const canRead = readerFor(ctx, { id: userId });
  const heads = recipeHeadsById(ctx.db, entries.map((entry) => entry.recipeId));
  return new Map([...heads].filter(([, recipe]) => recipe.visibility === "public" && recipe.ownerId !== userId && canRead(recipe)));
}

function ownersOfEntries(db: Db, entries: SavedRecipeRow[]): (entry: SavedRecipeRow) => RecipeOwner {
  const owners = ownersById(db, entries.map((entry) => entry.ownerId));
  return (entry) => ownerOrFallback(owners.get(entry.ownerId), entry.ownerId, entry.ownerName);
}

function entriesOf(db: Db, userId: string): SavedRecipeRow[] {
  return db.select().from(savedRecipes).where(eq(savedRecipes.userId, userId)).orderBy(desc(savedRecipes.savedAt), asc(savedRecipes.recipeId)).all();
}

export function listSaved(ctx: ServiceCtx, userId: string): SavedRecipe[] {
  const requests = new Map<string, Date>();
  for (const request of ctx.db.select().from(publicRequests).where(eq(publicRequests.userId, userId)).orderBy(asc(publicRequests.requestedAt)).all()) {
    requests.set(request.recipeId, request.requestedAt);
  }
  const entries = entriesOf(ctx.db, userId);
  const available = availableRows(ctx, userId, entries);
  const ownerOfEntry = ownersOfEntries(ctx.db, entries);
  const hiddenIds = entries.filter((entry) => !available.has(entry.recipeId)).map((entry) => entry.recipeId);
  // Still public means the owner is suspended: a request would change nothing
  const stillPublic = new Set(ctx.db.select({ id: recipes.id }).from(recipes).where(and(inArray(recipes.id, hiddenIds), eq(recipes.visibility, "public"))).all().map((row) => row.id));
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

export function availableSavedIds(ctx: ServiceCtx, userId: string): string[] {
  const entries = entriesOf(ctx.db, userId);
  const available = availableRows(ctx, userId, entries);
  return entries.filter((entry) => available.has(entry.recipeId)).map((entry) => entry.recipeId);
}

/** Newest first */
export function stubsFor(ctx: ServiceCtx, userId: string): RecipeStub[] {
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

function notifyPublicRequest(ctx: ServiceCtx, request: { requesterId: string; ownerId: string; recipeId: string; title: string }): void {
  notify(ctx, [request.ownerId], "public_request", { recipeId: request.recipeId, title: request.title, requesterName: shownNameOf(ctx.db, request.requesterId) });
}

/** One request per recipe per week, then 429 `rate_limited` */
export function requestPublic(ctx: ServiceCtx, viewer: { id: string }, recipeId: string, now = new Date()): { requestedAt: string } {
  const entry = ctx.db.select().from(savedRecipes).where(and(eq(savedRecipes.userId, viewer.id), eq(savedRecipes.recipeId, recipeId))).get();
  const recipe = findRecipeRow(ctx.db, recipeId);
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
    .where(and(eq(publicRequests.userId, viewer.id), eq(publicRequests.recipeId, recipeId), gt(publicRequests.requestedAt, daysFrom(now, -publicRequestDays))))
    .orderBy(desc(publicRequests.requestedAt))
    .get();
  if (recent) {
    throw new RateLimitedException((recent.requestedAt.getTime() + requestPauseMs - now.getTime()) / 1000, "You can ask once a week per recipe");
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
  const gone = { ownerId: deletedUserId, ownerName: deletedUserName };
  db.update(savedRecipes).set(gone).where(eq(savedRecipes.ownerId, userId)).run();
  db.update(recipes).set({ basedOnOwnerId: deletedUserId, basedOnOwnerName: deletedUserName }).where(eq(recipes.basedOnOwnerId, userId)).run();
}
