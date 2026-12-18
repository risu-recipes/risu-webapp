import type { Context } from "hono";
import type { AppContext } from "../context";
import { categoryInputSchema, categoryPatchSchema } from "@risu/shared/category";
import { createCategory, deleteCategory, listAdminCategories, listCategories, updateCategory } from "../lib/categories/categories";
import { parseJsonBody } from "../lib/http/parseBody";
import { assertCanBrowse } from "../lib/instance/access";
import { viewerOf } from "../lib/recipes/permissions";

const categoryId = (c: Context) => c.req.param("id") ?? "";

/** Open to visitors while public content is on */
export function getCategories(ctx: AppContext) {
  return (c: Context) => {
    assertCanBrowse(ctx, viewerOf(c));
    return c.json(listCategories(ctx.db));
  };
}

export function getAdminCategories(ctx: AppContext) {
  return (c: Context) => c.json(listAdminCategories(ctx.db));
}

export function postCategory(ctx: AppContext) {
  return async (c: Context) => c.json(createCategory(ctx, categoryInputSchema.parse(await parseJsonBody(c))), 201);
}

export function patchCategory(ctx: AppContext) {
  return async (c: Context) => c.json(updateCategory(ctx, categoryId(c), categoryPatchSchema.parse(await parseJsonBody(c))));
}

export function removeCategory(ctx: AppContext) {
  return (c: Context) => c.json(deleteCategory(ctx, categoryId(c)));
}
