import type { ApiKeyScope, CreatedApiKey } from "@risu/shared/apiKey";
import type { Recipe } from "@risu/shared/recipe";
import type { Hono } from "hono";
import type { AppEnv } from "../lib/auth/types";
import type { TestUser } from "./authHelpers";
import type { TestContext } from "./createTestContext";
import { apiKeyScopes, isAdminScope } from "@risu/shared/apiKey";
import { afterEach, beforeEach, expect } from "bun:test";
import { createApp } from "../app";
import { createTestUser, jsonOf, request } from "./authHelpers";
import { createTestContext } from "./createTestContext";

export interface ToolResult {
  isError?: boolean;
  content: { type: string; text: string }[];
  structuredContent?: any;
}

/** Every scope a normal user can put on a key */
export const userScopes: ApiKeyScope[] = apiKeyScopes.filter((scope) => !isAdminScope(scope));

/** Every scope, for an admin's key */
export const allScopes: ApiKeyScope[] = [...apiKeyScopes];

/** Keys with admin scopes must expire; a day is enough for a test */
export const expiryFor = (scopes: readonly ApiKeyScope[]): string | undefined => (scopes.some(isAdminScope) ? new Date(Date.now() + 86_400_000).toISOString() : undefined);

export const mcpPath = "/api/v1/mcp";
export const mcpHeaders = { accept: "application/json, text/event-stream" };
let nextId = 1;

/** Calls a JSON-RPC method of the MCP endpoint with an API key or access token, or without one when `secret` is undefined */
export function mcpRequest(app: Hono<AppEnv>, secret: string | undefined, method: string, params?: unknown) {
  return request(app, mcpPath, {
    body: { jsonrpc: "2.0", id: nextId++, method, params },
    headers: { ...mcpHeaders, ...(secret ? { authorization: `Bearer ${secret}` } : {}) },
  });
}

/**
 * A fresh app and database for every test in the file, plus helpers to call MCP tools with an API key.
 * Call it once at the top level of a test file.
 */
export function useMcpTestApp() {
  let test: TestContext;
  let app: ReturnType<typeof createApp>;

  function start(env: Record<string, string> = {}) {
    test = createTestContext(env);
    app = createApp(test.ctx);
  }

  beforeEach(() => start());

  afterEach(() => {
    test.cleanup();
  });

  /** Starts over with other settings */
  function restart(env: Record<string, string>) {
    test.cleanup();
    start(env);
  }

  async function createKey(user: TestUser, scopes: ApiKeyScope[] = userScopes): Promise<string> {
    const response = await request(app, "/api/v1/api-keys", { body: { name: "MCP", scopes, expiresAt: expiryFor(scopes) }, cookie: user.cookie });
    expect(response.status).toBe(201);
    return ((await jsonOf(response)) as CreatedApiKey).secret;
  }

  const rpc = (secret: string | undefined, method: string, params?: unknown) => mcpRequest(app, secret, method, params);

  /** Calls a tool and returns the raw result, errors included */
  async function callTool(secret: string, name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
    const response = await rpc(secret, "tools/call", { name, arguments: args });
    expect(response.status).toBe(200);
    const body = await jsonOf(response);
    expect(body.error).toBeUndefined();
    return body.result;
  }

  /** Calls a tool that must succeed and returns its structured content */
  async function toolData<T = any>(secret: string, name: string, args: Record<string, unknown> = {}): Promise<T> {
    const result = await callTool(secret, name, args);
    if (result.isError) {
      throw new Error(`${name} failed: ${result.content[0]?.text}`);
    }
    return result.structuredContent as T;
  }

  /** Calls a tool that must fail and returns its error text */
  async function toolError(secret: string, name: string, args: Record<string, unknown> = {}): Promise<string> {
    const result = await callTool(secret, name, args);
    expect(result.isError).toBe(true);
    return result.content[0]?.text ?? "";
  }

  /** Creates a recipe with the create_recipe tool; without overrides the private bread of `recipeBody` */
  async function createRecipe(secret: string, overrides: Record<string, unknown> = {}): Promise<Recipe> {
    return (await toolData<{ recipe: Recipe }>(secret, "create_recipe", recipeBody(overrides))).recipe;
  }

  /** Names of the tools the key's user sees */
  async function toolNames(secret: string): Promise<string[]> {
    const list = (await jsonOf(await rpc(secret, "tools/list"))).result.tools as { name: string }[];
    return list.map((tool) => tool.name).sort();
  }

  /** The first user of a fresh instance is the admin; alice is a normal user with a key that has every user scope */
  async function setup() {
    const admin = await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    return { admin, alice, secret: await createKey(alice) };
  }

  /** Like setup, but the key belongs to the admin and has every scope, admin ones included */
  async function setupAdmin() {
    const admin = await createTestUser(test.ctx);
    const alice = await createTestUser(test.ctx);
    return { admin, alice, secret: await createKey(admin, allScopes) };
  }

  return {
    get test() {
      return test;
    },
    get app() {
      return app;
    },
    restart,
    createKey,
    rpc,
    callTool,
    toolData,
    toolError,
    createRecipe,
    toolNames,
    setup,
    setupAdmin,
  };
}

/** A small valid recipe for create_recipe, with fields to override */
export const recipeBody = (overrides: Record<string, unknown> = {}) => ({
  title: "Bread",
  language: "en",
  amountsTo: { amount: 4, unit: "servings" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "flour", name: "Flour", amount: 500, unit: "g" }] }],
  stepCategories: [{ name: "", steps: [{ id: "bake", text: "Bake it" }] }],
  ...overrides,
});
