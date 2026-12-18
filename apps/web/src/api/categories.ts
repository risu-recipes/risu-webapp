import type { AdminCategory, Category, CategoryInput, CategoryPatch, DeletedCategory } from "@risu/shared/category";
import { request } from "./client";

export function listCategories(): Promise<Category[]> {
  return request("/categories");
}

/** With the number of recipes using each category (admins only) */
export function listAdminCategories(): Promise<AdminCategory[]> {
  return request("/admin/categories");
}

export function createCategory(input: CategoryInput): Promise<Category> {
  return request("/admin/categories", { method: "POST", body: input });
}

export function updateCategory(id: string, patch: CategoryPatch): Promise<Category> {
  return request(`/admin/categories/${encodeURIComponent(id)}`, { method: "PATCH", body: patch });
}

export function deleteCategory(id: string): Promise<DeletedCategory> {
  return request(`/admin/categories/${encodeURIComponent(id)}`, { method: "DELETE" });
}
