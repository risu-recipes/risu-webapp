import { errorCodes } from "@risu/shared/errors";
import { maxDisplayNameLength } from "@risu/shared/user";
import { Validator } from "@seriousme/openapi-schema-validator";
import { describe, expect, it } from "bun:test";
import { buildDocument, openApiPath, operationIdOf, sessionCookieName } from "./buildDocument";
import { routeRegistry } from "./routeRegistry";

type Json = Record<string, any>;

const document = buildDocument(routeRegistry, { title: "Recipes", version: "1.2.3", publicUrl: "https://recipes.example.com" }) as Json;
const operation = (method: string, path: string): Json => document.paths[path][method];

describe("buildDocument", () => {
  it("is a valid OpenAPI 3.1 document", async () => {
    const validator = new Validator();
    const result = await validator.validate(JSON.parse(JSON.stringify(document)));
    expect(result.errors).toBeUndefined();
    expect(result.valid).toBe(true);
    expect(validator.version).toBe("3.1");
  });

  it("resolves every $ref", () => {
    const refs = [...JSON.stringify(document).matchAll(/"\$ref":"#\/([^"]+)"/g)].map((match) => match[1] ?? "");
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      const target = ref.split("/").reduce<any>((node, part) => node?.[part], document);
      expect(target, ref).toBeDefined();
    }
  });

  it("describes every registered route once", () => {
    const operations = Object.values(document.paths).flatMap((item) => Object.keys(item as Json));
    expect(operations.length).toBe(routeRegistry.length);
  });

  it("lists the query parameters of the recipe list with their defaults", () => {
    const parameters = operation("get", "/api/v1/recipes").parameters as Json[];
    expect(parameters.map((parameter) => parameter.name)).toEqual(["scope", "sort", "page", "pageSize", "source", "category", "label", "q", "language", "totalTimeUnder", "difficulty"]);
    const scope = parameters.find((parameter) => parameter.name === "scope");
    expect(scope).toMatchObject({ in: "query", required: false, schema: { enum: ["mine", "household", "public", "all"], default: "mine" } });
    expect(parameters.find((parameter) => parameter.name === "pageSize")?.schema).toMatchObject({ maximum: 200, default: 50 });
  });

  it("describes path parameters", () => {
    expect(openApiPath("/api/v1/recipes/:id/steps/:stepId/picture")).toBe("/api/v1/recipes/{id}/steps/{stepId}/picture");
    const parameters = operation("put", "/api/v1/recipes/{id}/steps/{stepId}/picture").parameters as Json[];
    expect(parameters.filter((parameter) => parameter.in === "path").map((parameter) => parameter.name)).toEqual(["id", "stepId"]);
  });

  it("has the shared error shape with every error code", () => {
    const apiError = document.components.schemas.ApiError;
    expect(apiError.properties.error.enum).toEqual([...errorCodes]);
    expect(apiError.required).toEqual(["error"]);
    expect(operation("post", "/api/v1/recipes").responses["400"]).toEqual({ $ref: "#/components/responses/ValidationFailed" });
    expect(document.components.responses.ValidationFailed.content["application/json"].schema).toEqual({ $ref: "#/components/schemas/ApiError" });
  });

  it("names the scope a key needs", () => {
    expect(operation("get", "/api/v1/recipes")["x-required-scope"]).toBe("recipes:read");
    expect(operation("post", "/api/v1/recipes")["x-required-scope"]).toBe("recipes:write");
    expect(operation("get", "/api/v1/shopping-list")["x-required-scope"]).toBe("shopping_list:read");
    expect(operation("post", "/api/v1/meal-plan/fill")["x-required-scope"]).toBe("meal_plan:write");
    expect(operation("post", "/api/v1/meal-plan/shopping-list")).toMatchObject({ "x-required-scope": "shopping_list:write", "x-also-required-scopes": ["meal_plan:read", "recipes:read"] });
    expect(operation("post", "/api/v1/meal-plan/shopping-list").description).toContain("needs `meal_plan:read` and `recipes:read` as well");
    expect(operation("post", "/api/v1/recipes").security).toEqual([{ sessionCookie: [] }, { bearerKey: [] }]);
    expect(operation("get", "/api/v1/recipes").security).toEqual([{}, { sessionCookie: [] }, { bearerKey: [] }]);
  });

  it("marks routes keys cannot reach as session only", () => {
    for (const [method, path] of [["get", "/api/v1/api-keys"], ["post", "/api/v1/admin/users/{id}/reset-link"], ["get", "/api/v1/meal-plan/calendar-feed"], ["get", "/api/v1/webhooks"]] as const) {
      const item = operation(method, path);
      expect(item["x-required-scope"], path).toBeNull();
      expect(item.security.some((scheme: Json) => "bearerKey" in scheme), path).toBe(false);
    }
  });

  it("needs no login for public routes", () => {
    expect(operation("get", "/api/v1/health").security).toEqual([]);
    expect(operation("get", "/api/v1/openapi.json").security).toEqual([]);
    expect(operation("get", "/api/v1/shared/{token}").security).toEqual([]);
  });

  it("documents bodies and answers with named schemas", () => {
    const create = operation("post", "/api/v1/api-keys");
    expect(create.requestBody.content["application/json"].schema).toEqual({ $ref: "#/components/schemas/ApiKeyInput" });
    expect(document.components.schemas.ApiKeyInput.properties.scopes.items.enum).toContain("recipes:read");
    expect(create.responses["201"].content["application/json"].schema).toEqual({ $ref: "#/components/schemas/CreatedApiKey" });
    expect(document.components.schemas.CreatedApiKey.required).toEqual(["key", "secret"]);
  });

  it("describes share links with the url their owner can copy again", () => {
    expect(operation("get", "/api/v1/me/share-links").responses["200"].content["application/json"].schema).toEqual({ $ref: "#/components/schemas/MyShareLinks" });
    expect(operation("post", "/api/v1/recipes/{id}/share-links").responses["201"].content["application/json"].schema).toEqual({ $ref: "#/components/schemas/CreatedShareLink" });
    expect(document.components.schemas.MyShareLinks.properties.items.items.required).toEqual(expect.arrayContaining(["url", "recipe"]));
  });

  it("gives the setup name the same limit as the server", () => {
    expect(document.components.schemas.SetupInput.properties.displayName.maxLength).toBe(maxDisplayNameLength);
  });

  it("shows request defaults as optional and answers as complete", () => {
    expect(document.components.schemas.RecipeCreate.required).toEqual(["title", "language"]);
    expect(document.components.schemas.Recipe.required).toContain("description");
    expect(JSON.stringify(document)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/);
  });

  it("uses 204 for deletes without an answer and binary for uploads", () => {
    expect(Object.keys(operation("delete", "/api/v1/recipes/{id}").responses)).toContain("204");
    expect(operation("put", "/api/v1/recipes/{id}/cover").requestBody.content["image/*"].schema).toEqual({ type: "string", format: "binary" });
  });

  it("names the open answer shape and the signed-in user once", () => {
    expect(operation("get", "/api/v1/admin/overview").responses["200"].content["application/json"].schema).toEqual({ $ref: "#/components/schemas/AnyObject" });
    expect(operation("get", "/api/v1/me").responses["200"].content["application/json"].schema).toEqual({ $ref: "#/components/schemas/Me" });
    expect(Object.keys(document.components.schemas)).not.toContain("GetOpenapiJsonResponse");
  });

  it("names the session cookie as Better Auth sets it", () => {
    expect(sessionCookieName("https://recipes.example.com")).toBe("__Secure-better-auth.session_token");
    expect(sessionCookieName("http://localhost:3000")).toBe("better-auth.session_token");
    expect(sessionCookieName(undefined)).toBe("better-auth.session_token");
    expect(document.components.securitySchemes.sessionCookie.name).toBe("__Secure-better-auth.session_token");
  });

  it("lists 401 and 403 wherever a key is checked, also on routes open to visitors", () => {
    const list = operation("get", "/api/v1/recipes");
    expect(list.responses["401"]).toEqual({ $ref: "#/components/responses/Unauthorized" });
    expect(list.responses["403"]).toEqual({ $ref: "#/components/responses/Forbidden" });
    expect(operation("get", "/api/v1/health").responses["401"]).toBeUndefined();
  });

  it("describes saved recipes and stubs with when the recipe was deleted", () => {
    expect(document.components.schemas.SavedRecipes.properties.items.items.required).toContain("deletedAt");
    expect(operation("get", "/api/v1/recipes").responses["200"].content["application/json"].schema).toEqual({ $ref: "#/components/schemas/LibraryPage" });
    const entries = document.components.schemas.LibraryPage.properties.items.items.anyOf as Json[];
    expect(entries.some((entry) => entry.required?.includes("deletedAt"))).toBe(true);
  });

  it("lists 429 with Retry-After on rate limited routes and wherever an API key is counted", () => {
    const rateLimited = { $ref: "#/components/responses/RateLimited" };
    expect(operation("put", "/api/v1/me/avatar").responses["429"]).toEqual(rateLimited);
    expect(operation("post", "/api/v1/household/invites").responses["429"]).toEqual(rateLimited);
    expect(operation("get", "/api/v1/shared/{token}").responses["429"]).toEqual(rateLimited);
    expect(operation("get", "/api/v1/recipes").responses["429"]).toEqual(rateLimited);
    expect(operation("get", "/api/v1/health").responses["429"]).toBeUndefined();
    expect(document.components.responses.RateLimited.headers["Retry-After"].schema).toEqual({ type: "integer", minimum: 1 });
  });

  it("lists the answers of switched off features", () => {
    for (const [method, path, feature] of [["get", "/api/v1/api-keys", "api.enabled"], ["post", "/api/v1/webhooks", "webhooks.enabled"]] as const) {
      expect(operation(method, path).responses["404"]).toEqual({ $ref: "#/components/responses/NotFound" });
      expect(operation(method, path).description).toContain(`while \`${feature}\` is off`);
    }
    expect(document.components.responses.Unauthorized.description).toContain("api.enabled");
    expect(document.components.schemas.PublicInstance.required).toEqual(expect.arrayContaining(["apiEnabled", "mcpEnabled", "webhooksEnabled"]));
  });

  it("marks bodies the route also takes when left out as optional", () => {
    expect(operation("post", "/api/v1/meal-plan/fill").requestBody.required).toBe(false);
    expect(operation("post", "/api/v1/admin/reports/{id}/dismiss").requestBody.required).toBe(false);
    expect(operation("post", "/api/v1/recipes").requestBody.required).toBe(true);
  });

  it("keeps the documented limits in step with the routes", () => {
    expect(operation("get", "/api/v1/admin/users").parameters.find((parameter: Json) => parameter.name === "pageSize").schema.maximum).toBe(100);
    expect(operation("get", "/api/v1/household/invites/lookup").parameters.find((parameter: Json) => parameter.name === "token").schema.maxLength).toBe(200);
  });

  it("derives readable operation ids", () => {
    expect(operationIdOf({ method: "GET", path: "/api/v1/recipes/:id" })).toBe("getRecipesById");
    expect(operationIdOf({ method: "POST", path: "/api/v1/shopping-list/clear-checked" })).toBe("postShoppingListClearChecked");
    expect(operationIdOf({ method: "GET", path: "/api/v1/openapi.json" })).toBe("getOpenapiJson");
  });
});
