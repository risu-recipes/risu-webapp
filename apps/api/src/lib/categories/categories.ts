import type { AdminCategory, Category, CategoryInput, CategoryPatch, DeletedCategory } from "@risu/shared/category";
import type { ServiceCtx } from "../../context";
import type { CategoryRow } from "../../db/schema";
import { liveResources } from "@risu/shared/live";
import { count, eq } from "drizzle-orm";
import { categories, recipeCategories } from "../../db/schema";
import { CodedHttpException } from "../http/errors";
import { publishInstanceChanged } from "../instance/instanceEvents";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

function toCategory(row: CategoryRow): Category {
  return { id: row.id, name: row.name, icon: row.icon, tint: row.tint, mealShare: row.mealShare };
}

function findRow(db: ServiceCtx["db"], id: string): CategoryRow {
  const row = db.select().from(categories).where(eq(categories.id, id)).get();
  if (!row) {
    throw new CodedHttpException(404, "not_found", "Category not found");
  }
  return row;
}

/** Names are unique ignoring case; `exceptId` lets a category keep its own name */
function assertNameFree(db: ServiceCtx["db"], name: string, exceptId?: string): void {
  const taken = db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .all()
    .some((row) => row.id !== exceptId && row.name.toLowerCase() === name.toLowerCase());
  if (taken) {
    throw new CodedHttpException(409, "conflict", "A category with this name exists");
  }
}

export function listCategories(db: ServiceCtx["db"]): Category[] {
  return db.select().from(categories).all().map(toCategory).sort(byName);
}

export function listAdminCategories(db: ServiceCtx["db"]): AdminCategory[] {
  const counts = new Map(
    db
      .select({ categoryId: recipeCategories.categoryId, value: count() })
      .from(recipeCategories)
      .groupBy(recipeCategories.categoryId)
      .all()
      .map((row) => [row.categoryId, row.value])
  );
  return db
    .select()
    .from(categories)
    .all()
    .map((row) => ({ ...toCategory(row), recipeCount: counts.get(row.id) ?? 0, createdAt: row.createdAt.toISOString() }))
    .sort(byName);
}

function toAdminCategory(db: ServiceCtx["db"], id: string): AdminCategory {
  return listAdminCategories(db).find((category) => category.id === id)!;
}

export function createCategory(ctx: ServiceCtx, input: CategoryInput): AdminCategory {
  assertNameFree(ctx.db, input.name);
  const row = ctx.db.insert(categories).values(input).returning().get();
  publishInstanceChanged(ctx, liveResources.categories);
  return toAdminCategory(ctx.db, row.id);
}

export function updateCategory(ctx: ServiceCtx, id: string, patch: CategoryPatch): AdminCategory {
  findRow(ctx.db, id);
  if (patch.name !== undefined) {
    assertNameFree(ctx.db, patch.name, id);
  }
  ctx.db.update(categories).set(patch).where(eq(categories.id, id)).run();
  publishInstanceChanged(ctx, liveResources.categories);
  return toAdminCategory(ctx.db, id);
}

/**
 * Removes the category from every recipe that has it (the join rows cascade) and says how many those were.
 * Meal plan rules that name the category keep the id; the meal plan shows them as broken (healthOf in lib/mealPlan/pool.ts).
 */
export function deleteCategory(ctx: ServiceCtx, id: string): DeletedCategory {
  findRow(ctx.db, id);
  const affectedRecipes = toAdminCategory(ctx.db, id).recipeCount;
  ctx.db.delete(categories).where(eq(categories.id, id)).run();
  publishInstanceChanged(ctx, liveResources.categories);
  return { affectedRecipes };
}
