import type { CreatedApiKey } from "@risu/shared/apiKey";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { rateLimits } from "../lib/http/rateLimits";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

const fixture = (name: string) => readFileSync(join(import.meta.dirname, "../lib/imports/fromLink/fixtures", name), "utf8");
const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

let server: ReturnType<typeof Bun.serve>;
let base: string;
let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname;
      const html = { headers: { "content-type": "text/html" } };
      if (path === "/pancakes") {
        // The picture of the fixture lives on its own host name, so serve a recipe that points at this server
        return new Response(fixture("sections.html").replace("https://example.test/cake.png", `${base}/cake.png`), html);
      }
      if (path === "/categorised") {
        return new Response("<script type=\"application/ld+json\">{\"@type\":\"Recipe\",\"name\":\"Stew\",\"recipeCategory\":\"dinner, Unknown\",\"recipeIngredient\":[\"1 pot\"]}</script>", html);
      }
      if (path === "/cake.png") {
        return new Response(png, { headers: { "content-type": "image/png" } });
      }
      if (path === "/no-recipe") {
        return new Response(fixture("no-recipe.html"), html);
      }
      if (path === "/refused") {
        return new Response("Forbidden", { status: 403 });
      }
      if (path === "/pdf") {
        return new Response("%PDF", { headers: { "content-type": "application/pdf" } });
      }
      return new Response("nothing", { status: 404 });
    },
  });
  base = `http://127.0.0.1:${server.port}`;
});

afterAll(() => {
  void server.stop(true);
});

function boot(env: Record<string, string> = {}) {
  test?.cleanup();
  test = createTestContext({ RISU_RECIPES_IMPORT_ALLOW_PRIVATE_TARGETS: "true", ...env });
  app = createApp(test.ctx);
}

beforeEach(() => boot());
afterEach(() => test.cleanup());

const importUrl = (cookie: string | undefined, url: unknown, headers: Record<string, string> = {}) => request(app, "/api/v1/recipes/import-url", { body: { url }, cookie, headers });

describe("POST /api/v1/recipes/import-url", () => {
  it("returns the recipe and the picture, and saves nothing", async () => {
    const user = await createTestUser(test.ctx);
    const response = await importUrl(user.cookie, `${base}/pancakes`);
    expect(response.status).toBe(200);
    const body = await jsonOf(response);
    expect(body.recipe.title).toBe("Layer Cake");
    expect(body.recipe.sources).toEqual([{ name: "127.0.0.1", url: `${base}/pancakes` }]);
    expect(body.cover).toEqual({ contentType: "image/png", data: Buffer.from(png).toString("base64") });
    const list = await jsonOf(await request(app, "/api/v1/recipes", { cookie: user.cookie }));
    expect(list.total).toBe(0);
  });

  it("matches the categories of the instance by name", async () => {
    const user = await createTestUser(test.ctx);
    // Instances start with some categories, Dinner among them
    const dinner = (await jsonOf(await request(app, "/api/v1/categories", { cookie: user.cookie }))).find((category: { name: string }) => category.name === "Dinner");
    const body = await jsonOf(await importUrl(user.cookie, `${base}/categorised`));
    expect(body.recipe.categoryIds).toEqual([dinner.id]);
  });

  it("needs a signed-in user", async () => {
    expect((await importUrl(undefined, `${base}/pancakes`)).status).toBe(401);
  });

  it("works with an API key that has recipes:write, not with a read-only key", async () => {
    const user = await createTestUser(test.ctx);
    const key = async (scopes: string[]) => ((await jsonOf(await request(app, "/api/v1/api-keys", { body: { name: "k", scopes, expiresAt: null }, cookie: user.cookie }))) as CreatedApiKey).secret;
    const write = await key(["recipes:write"]);
    expect((await importUrl(undefined, `${base}/pancakes`, { authorization: `Bearer ${write}` })).status).toBe(200);
    const read = await key(["recipes:read"]);
    const refused = await importUrl(undefined, `${base}/pancakes`, { authorization: `Bearer ${read}` });
    expect(refused.status).toBe(403);
    expect((await jsonOf(refused)).error).toBe("insufficient_scope");
  });

  it.each([
    ["not a link", 400, "invalid_url"],
    ["ftp://example.com/x", 400, "invalid_url"],
    ["http://169.254.169.254/latest/meta-data/", 400, "blocked_target"],
  ])("answers %s with %d %s", async (url, status, code) => {
    const user = await createTestUser(test.ctx);
    const response = await importUrl(user.cookie, url);
    expect(response.status).toBe(status);
    expect((await jsonOf(response)).error).toBe(code);
  });

  it("refuses addresses on this machine unless the switch is on", async () => {
    boot({ RISU_RECIPES_IMPORT_ALLOW_PRIVATE_TARGETS: "false" });
    const user = await createTestUser(test.ctx);
    for (const url of [`${base}/pancakes`, "http://localhost/x", "http://10.0.0.1/"]) {
      const response = await importUrl(user.cookie, url);
      expect(response.status).toBe(400);
      expect((await jsonOf(response)).error).toBe("blocked_target");
    }
  });

  it("tells a missing page, a refusing site and a page that is not HTML apart", async () => {
    const user = await createTestUser(test.ctx);
    for (const [path, code] of [["/missing", "page_not_found"], ["/refused", "site_refused"], ["/pdf", "not_a_web_page"]]) {
      const response = await importUrl(user.cookie, `${base}${path}`);
      expect(response.status).toBe(422);
      expect((await jsonOf(response)).error).toBe(code);
    }
  });

  it("answers no_recipe_found for a page without a recipe", async () => {
    const user = await createTestUser(test.ctx);
    const response = await importUrl(user.cookie, `${base}/no-recipe`);
    expect(response.status).toBe(422);
    expect((await jsonOf(response)).error).toBe("no_recipe_found");
  });

  it("validates the body", async () => {
    const user = await createTestUser(test.ctx);
    for (const body of [{}, { url: "" }, { url: 5 }]) {
      expect((await request(app, "/api/v1/recipes/import-url", { body, cookie: user.cookie })).status).toBe(400);
    }
  });

  it("is limited per user", async () => {
    boot({ RISU_AUTH_RATE_LIMIT_ENABLED: "true" });
    const user = await createTestUser(test.ctx);
    const other = await createTestUser(test.ctx);
    for (let index = 0; index < rateLimits.recipeImportUrl.max; index++) {
      expect((await importUrl(user.cookie, "not a link")).status).toBe(400);
    }
    const limited = await importUrl(user.cookie, "not a link");
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).not.toBeNull();
    expect((await importUrl(other.cookie, "not a link")).status).toBe(400);
  });
});
