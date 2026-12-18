import type { ExportedRecipe, UserExport } from "@risu/shared/export";
import type { AppContext } from "../../context";
import type { AuthUser } from "../auth/types";
import { exportFormatVersion } from "@risu/shared/export";
import { recipeCoverUrl, stepPictureUrl } from "@risu/shared/image";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { cookedEvents, householdMembers, households, labels, recipes, shoppingLists, userRecipeLabels } from "../../db/schema";
import { toPublicUser } from "../auth/publicUser";
import { listCategories } from "../categories/categories";
import { exportSavedCollections } from "../collections/savedCollections";
import { getPreferences } from "../notifications/preferences";
import { getRecipe } from "../recipes/recipes";
import { listSaved } from "../recipes/saved";
import { readList } from "../shopping/shoppingList";
import { exportCollections, exportMealPlan, exportRatings } from "./exportPlanning";

type Ctx = Pick<AppContext, "db" | "config" | "images" | "live" | "mailer" | "webhooks" | "log">;

function exportedRecipe(ctx: Ctx, user: AuthUser, id: string): ExportedRecipe {
  const { lastCookedAt: _lastCookedAt, saved: _saved, ...recipe } = getRecipe(ctx, user, id);
  return {
    ...recipe,
    coverUrl: recipeCoverUrl(recipe, "cover"),
    stepPictureUrls: Object.fromEntries(recipe.stepPictureIds.map((stepId) => [stepId, stepPictureUrl(recipe, stepId)!])),
  };
}

/**
 * Everything the user owns, as one JSON document (see `UserExport`). Every query is scoped to the user's
 * own id: other people's recipes appear only as references, and the household only by name and role.
 */
export function buildUserExport(ctx: Ctx, user: AuthUser, now = new Date()): UserExport {
  const { db } = ctx;
  const ownRecipes = db.select({ id: recipes.id }).from(recipes).where(eq(recipes.ownerId, user.id)).orderBy(asc(recipes.createdAt), asc(recipes.id)).all();
  const exported = ownRecipes.map(({ id }) => exportedRecipe(ctx, user, id));

  const assignments = db
    .select({ recipeId: userRecipeLabels.recipeId, labelId: userRecipeLabels.labelId })
    .from(userRecipeLabels)
    .where(eq(userRecipeLabels.userId, user.id))
    .orderBy(asc(userRecipeLabels.recipeId), asc(userRecipeLabels.labelId))
    .all();
  const labelIds = [...new Set(assignments.map((row) => row.labelId))];
  const usedLabels = labelIds.length === 0 ? [] : db.select().from(labels).where(inArray(labels.id, labelIds)).orderBy(asc(sql`lower(${labels.text})`), asc(labels.id)).all();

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
    .where(and(eq(shoppingLists.ownerType, "user"), eq(shoppingLists.ownerId, user.id)))
    .get();
  const list = personalList ? readList(db, personalList.id) : null;

  const household = db
    .select({ name: households.name, manager: households.managerUserId })
    .from(householdMembers)
    .innerJoin(households, eq(households.id, householdMembers.householdId))
    .where(eq(householdMembers.userId, user.id))
    .get();

  return {
    formatVersion: exportFormatVersion,
    exportedAt: now.toISOString(),
    profile: toPublicUser(user),
    recipes: exported,
    categories: listCategories(db).filter((category) => categoryIds.has(category.id)),
    labels: usedLabels.map((row) => ({ id: row.id, text: row.text, color: row.color, icon: row.icon })),
    labelAssignments: assignments,
    cooked,
    saved: listSaved(ctx, user.id),
    shoppingList: list && { recipes: list.recipes, manual: list.manual },
    household: household ? { name: household.name, role: household.manager === user.id ? "manager" : "member" } : null,
    collections: exportCollections(db, user.id),
    savedCollections: exportSavedCollections(ctx, user.id),
    ratings: exportRatings(db, user.id),
    notificationPreferences: getPreferences(ctx, user).kinds,
    mealPlan: exportMealPlan(db, user.id),
  };
}
