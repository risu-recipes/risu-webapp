import type { ExportedRecipe, UserExport } from "@risu/shared/export";
import type { Recipe } from "@risu/shared/recipe";
import type { ServiceCtx } from "../../context";
import type { AuthUser } from "../auth/types";
import type { ImageRef } from "../storage/keys";
import { exportFormatVersion } from "@risu/shared/export";
import { centredPosition } from "@risu/shared/image";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { cookedEvents, householdMembers, households, labels, shoppingLists, userRecipeLabels } from "../../db/schema";
import { toPublicUser } from "../auth/account/publicUser";
import { listCategories } from "../categories/categories";
import { exportSavedCollections } from "../collections/savedCollections";
import { ownedBy } from "../households/activeOwner";
import { positionOf } from "../images/imageService";
import { getPreferences } from "../notifications/preferences";
import { getOwnRecipes } from "../recipes/recipeView";
import { listSaved } from "../recipes/saved";
import { readList } from "../shopping/shoppingList";
import { imageKey } from "../storage/keys";
import { exportNotifications, exportReports, exportShareLinks, exportWebhooks } from "./exportAccount";
import { exportCollections, exportMealPlan, exportRatings } from "./exportContent";
import { getNutritionProfile } from "./nutritionProfile";

/** A picture of the export: where it goes in the zip and the storage key it is read from */
export interface ExportFile {
  path: string;
  key: string;
}

export interface BuiltExport {
  data: UserExport;
  files: ExportFile[];
}

/** Inside the zip, pictures keep the layout of the image storage below `pictures/` */
function fileOf(ref: ImageRef, files: ExportFile[]): string {
  const key = imageKey(ref);
  const path = `pictures/${key}`;
  files.push({ path, key });
  return path;
}

function exportedRecipe(full: Recipe, files: ExportFile[]): ExportedRecipe {
  // The linked foods and the nutrition come from this server's food list and are worked out again wherever the recipe is read
  const { lastCookedAt: _lastCookedAt, saved: _saved, nutrition: _nutrition, ingredientFoods: _ingredientFoods, ...recipe } = full;
  return {
    ...recipe,
    coverFile: recipe.hasCover ? fileOf({ kind: "cover", recipeId: recipe.id }, files) : null,
    stepPictureFiles: Object.fromEntries(recipe.stepPictureIds.map((stepId) => [stepId, fileOf({ kind: "step", recipeId: recipe.id, stepId }, files)])),
  };
}

/**
 * Everything the user owns, as one JSON document (see `UserExport`), and the pictures that go beside it. Every
 * query is scoped to the user's own id: other people's recipes appear only as references, and the household only
 * by name and role.
 */
export function buildUserExport(ctx: ServiceCtx, user: AuthUser, now = new Date()): BuiltExport {
  const { db } = ctx;
  const files: ExportFile[] = [];
  const exported = getOwnRecipes(ctx, user).map((recipe) => exportedRecipe(recipe, files));
  const avatar: ImageRef = { kind: "avatar", userId: user.id };
  const avatarRow = ctx.images.find(avatar);
  const avatarFile = avatarRow ? fileOf(avatar, files) : null;

  const assignments = db
    .select({ recipeId: userRecipeLabels.recipeId, labelId: userRecipeLabels.labelId })
    .from(userRecipeLabels)
    .where(eq(userRecipeLabels.userId, user.id))
    .orderBy(asc(userRecipeLabels.recipeId), asc(userRecipeLabels.labelId))
    .all();
  const labelIds = [...new Set(assignments.map((row) => row.labelId))];
  const usedLabels = db.select().from(labels).where(inArray(labels.id, labelIds)).orderBy(asc(sql`lower(${labels.text})`), asc(labels.id)).all();

  const categoryIds = new Set(exported.flatMap((recipe) => recipe.categoryIds));

  const cooked = db
    .select()
    .from(cookedEvents)
    .where(eq(cookedEvents.userId, user.id))
    .orderBy(asc(cookedEvents.cookedAt), asc(cookedEvents.id))
    .all()
    .map((event) => ({ id: event.id, recipeId: event.recipeId, cookedAt: event.cookedAt.toISOString() }));

  const personalList = db
    .select({ id: shoppingLists.id })
    .from(shoppingLists)
    .where(ownedBy(shoppingLists, { ownerType: "user", ownerId: user.id }))
    .get();
  const list = personalList ? readList(db, personalList.id) : null;

  const household = db
    .select({ name: households.name, manager: households.managerUserId })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(householdMembers.userId, user.id))
    .get();

  const data: UserExport = {
    formatVersion: exportFormatVersion,
    exportedAt: now.toISOString(),
    profile: toPublicUser(user),
    avatarFile,
    recipes: exported,
    categories: listCategories(db).filter((category) => categoryIds.has(category.id)),
    labels: usedLabels.map((row) => ({ id: row.id, text: row.text, color: row.color, icon: row.icon })),
    labelAssignments: assignments,
    cooked,
    saved: listSaved(ctx, user.id),
    shoppingList: list && { recipes: list.recipes, manual: list.manual },
    household: household ? { name: household.name, role: household.manager === user.id ? "manager" : "member" } : null,
    collections: exportCollections(db, user.id, (collectionId) => {
      const cover: ImageRef = { kind: "collection-cover", collectionId };
      const row = ctx.images.find(cover);
      return row === null ? { coverFile: null, coverPosition: centredPosition } : { coverFile: fileOf(cover, files), coverPosition: positionOf(row) };
    }),
    savedCollections: exportSavedCollections(ctx, user.id),
    ratings: exportRatings(db, user.id),
    notificationPreferences: getPreferences(ctx, user, { allKinds: true }).kinds,
    nutritionProfile: getNutritionProfile(ctx, user.id),
    mealPlan: exportMealPlan(db, user.id),
    notifications: exportNotifications(ctx, user.id),
    reports: exportReports(ctx, user.id),
    webhooks: exportWebhooks(ctx, user.id),
    shareLinks: exportShareLinks(ctx, user.id),
  };
  return { data, files };
}
