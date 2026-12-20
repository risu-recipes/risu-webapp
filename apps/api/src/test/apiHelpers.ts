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
export async function createRecipe(app: Hono<AppEnv>, user: Pick<TestUser, "cookie">, overrides: Record<string, unknown> = {}): Promise<{ id: string; [key: string]: any }> {
  const response = await call(app, user, "/recipes", { body: { title: "Soup", language: "en", ...overrides } });
  expect(response.status).toBe(201);
  return jsonOf(response);
}
