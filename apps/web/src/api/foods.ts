import type { AdminFood, AdminFoodFilter, AdminFoodPage, FoodInput, FoodNamesList, UnmatchedFoodNameCount, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import type { UsdaFood } from "@risu/shared/foods/foodData";
import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import { request } from "./client";

const foodPath = (id: string) => `/admin/foods/${encodeURIComponent(id)}`;

/** Every food ingredients can link to; the browser revalidates it with its ETag, so a second load is cheap */
export function getFoodNames(): Promise<FoodNamesList> {
  return request("/foods");
}

export function listAdminFoods(query: { q?: string; filter?: AdminFoodFilter; language: FoodLanguageCode; page: number; pageSize: number }): Promise<AdminFoodPage> {
  return request("/admin/foods", { query });
}

export function getAdminFood(id: string): Promise<AdminFood> {
  return request(foodPath(id));
}

/** Takes the form's fields; the server fills in a missing name, plural or language */
export function createFood(input: FoodInput): Promise<AdminFood> {
  return request("/admin/foods", { method: "POST", body: input });
}

export function updateFood(id: string, input: FoodInput): Promise<AdminFood> {
  return request(foodPath(id), { method: "PUT", body: input });
}

export async function deleteFood(id: string): Promise<void> {
  await request(foodPath(id), { method: "DELETE" });
}

export function restoreFood(id: string): Promise<AdminFood> {
  return request(`${foodPath(id)}/restore`, { method: "POST" });
}

export function resetFood(id: string): Promise<AdminFood> {
  return request(`${foodPath(id)}/reset`, { method: "POST" });
}

export function addFoodSpelling(id: string, language: FoodLanguageCode, spelling: string): Promise<AdminFood> {
  return request(`${foodPath(id)}/spellings`, { method: "POST", body: { language, spelling } });
}

export function getUnmatchedFoodNames(): Promise<UnmatchedFoodNames> {
  return request("/admin/foods/unmatched");
}

export function getUnmatchedFoodNameCount(): Promise<UnmatchedFoodNameCount> {
  return request("/admin/foods/unmatched/count");
}

export async function ignoreFoodName(name: string): Promise<void> {
  await request("/admin/foods/ignored", { method: "POST", body: { name } });
}

export async function unignoreFoodName(name: string): Promise<void> {
  await request("/admin/foods/ignored", { method: "DELETE", query: { name } });
}

export function searchUsda(q: string): Promise<UsdaFood[]> {
  return request("/admin/foods/usda", { query: { q } });
}
