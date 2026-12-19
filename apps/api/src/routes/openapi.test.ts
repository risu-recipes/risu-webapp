import { afterEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test.cleanup();
});

function appWith(env: Record<string, string> = {}) {
  test = createTestContext(env);
  return createApp(test.ctx);
}

describe("OpenAPI routes", () => {
  it("serves the document to everyone, cached", async () => {
    const app = appWith();
    const response = await request(app, "/api/v1/openapi.json");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("public, max-age=3600");
    const document = await jsonOf(response);
    expect(document.openapi).toBe("3.1.0");
    expect(document.servers).toEqual([{ url: "https://recipes.example.com" }]);
    expect(Object.keys(document.paths).length).toBeGreaterThan(100);
  });

  it("answers 304 when the client has the current version", async () => {
    const app = appWith();
    const first = await request(app, "/api/v1/openapi.json");
    const etag = first.headers.get("etag") ?? "";
    expect(etag).not.toBe("");
    const second = await request(app, "/api/v1/openapi.json", { headers: { "if-none-match": etag } });
    expect(second.status).toBe(304);
    expect((await request(app, "/api/v1/openapi.json", { headers: { "if-none-match": `W/${etag}` } })).status).toBe(304);
  });

  it("is open to API keys, read only", async () => {
    const app = appWith();
    const user = await createTestUser(test.ctx);
    const created = await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "Docs", scopes: ["shopping_list:read"] }, cookie: user.cookie }));
    const headers = { authorization: `Bearer ${created.secret}` };
    expect((await request(app, "/api/v1/openapi.json", { headers })).status).toBe(200);
    expect((await request(app, "/api/v1/openapi.json", { method: "POST", headers })).status).toBe(403);
  });

  it("serves a self-contained docs page", async () => {
    const response = await request(appWith(), "/api/docs");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("/api/v1/recipes");
    expect(html).toContain("/api/v1/openapi.json");
    expect(html).not.toContain("<script");
    expect(html).not.toMatch(/https?:\/\/(?!recipes\.example\.com)/);
  });

  it("sends a strict content security policy with the docs page", async () => {
    const response = await request(appWith(), "/api/docs");
    expect(response.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("is off with api.docs_enabled=false", async () => {
    const app = appWith({ RISU_API_DOCS_ENABLED: "false" });
    expect((await request(app, "/api/v1/openapi.json")).status).toBe(404);
    expect((await request(app, "/api/docs")).status).toBe(404);
  });
});
