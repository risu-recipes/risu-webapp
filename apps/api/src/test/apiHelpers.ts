import type { Recipe } from "@risu/shared/recipe";
import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { TestUser } from "./authHelpers";
import { expect } from "bun:test";
import { jsonOf, request } from "./authHelpers";

/**
 * Calls the API as a user (or as a visitor when `user` is undefined): `call(app, alice, "/recipes")`.
 * The path starts after `/api/v1`; the method is GET without a body and POST with one unless given.
 */
export function call(app: Hono<AppEnv>, user: Pick<TestUser, "cookie"> | undefined, path: string, options: { method?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  return request(app, `/api/v1${path}`, { ...options, cookie: user?.cookie });
}

/** Creates a recipe through the API and checks that it worked; returns the saved recipe */
export async function createRecipe(app: Hono<AppEnv>, user: Pick<TestUser, "cookie">, overrides: Record<string, unknown> = {}): Promise<Recipe> {
  const response = await call(app, user, "/recipes", { body: { title: "Soup", language: "en", ...overrides } });
  expect(response.status).toBe(201);
  return jsonOf(response);
}

/** Creates a public recipe with an ingredient and two steps (`s1` and `s2`), for tests about what others do with it */
export function createPublicRecipe(app: Hono<AppEnv>, user: Pick<TestUser, "cookie">, title: string, overrides: Record<string, unknown> = {}): Promise<Recipe> {
  return createRecipe(app, user, {
    title,
    visibility: "public",
    amountsTo: { amount: 2, unit: "servings" },
    ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Water", amount: 1, unit: "l" }] }],
    stepCategories: [{ name: "", steps: [{ id: "s1", text: "Boil" }, { id: "s2", text: "Stir" }] }],
    ...overrides,
  });
}

/** Saves `recipe` with some fields changed; the rest is saved as it is in `recipe`, not as it is stored by now */
export async function updateRecipe(app: Hono<AppEnv>, user: Pick<TestUser, "cookie">, recipe: Recipe, changes: Record<string, unknown>): Promise<void> {
  const response = await call(app, user, `/recipes/${recipe.id}`, { method: "PUT", body: { ...recipe, ...changes } });
  expect(response.status).toBe(200);
}
