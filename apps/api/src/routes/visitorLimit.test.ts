import type { TestUser } from "../test/authHelpers";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createApp } from "../app";
import { createApiKey } from "../lib/apiKeys/apiKeys";
import { rateLimits } from "../lib/http/rateLimits";
import { updateSettings } from "../lib/instance/settings";
import { routeRegistry } from "../lib/openapi/routeRegistry";
import { createRecipe } from "../test/apiHelpers";
import { createTestUser, jsonOf, request } from "../test/authHelpers";
import { createTestContext } from "../test/createTestContext";

let test: ReturnType<typeof createTestContext>;
let app: ReturnType<typeof createApp>;
let owner: TestUser;

async function start(env: Record<string, string> = {}) {
  test = createTestContext({ RISU_AUTH_RATE_LIMIT_ENABLED: "true", ...env });
  app = createApp(test.ctx);
  owner = await createTestUser(test.ctx);
  updateSettings(test.ctx, { publicContent: true });
}

beforeEach(() => start());

afterEach(() => {
  test.cleanup();
});

const { max } = rateLimits.visitor;
const visit = (path: string, options: Parameters<typeof request>[2] = {}) => request(app, `/api/v1${path}`, options);
const useUp = async (options?: Parameters<typeof request>[2]) => {
  for (let index = 0; index < max; index++) {
    expect((await visit("/categories", options)).status).toBe(200);
  }
};

/** What visitors may read of the public content. Pictures are not counted, and the username check has a limit of its own */
const publicRoutes = routeRegistry
  .filter((route) => route.auth === "optional" && !route.path.startsWith("/api/v1/images/") && route.path !== "/api/v1/users/username-available")
  .map((route) => route.path.replace("/api/v1", ""));

describe("the limit for visitors", () => {
  it("counts every route with public content together, and says when to try again", async () => {
    expect(publicRoutes).toContain("/cook/similar");
    await useUp();
    for (const path of publicRoutes) {
      const response = await visit(path);
      expect({ path, status: response.status }).toEqual({ path, status: 429 });
      expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(await jsonOf(response)).toMatchObject({ error: "rate_limited" });
    }
  });

  it("is per address", async () => {
    await useUp({ peerIp: "203.0.113.9" });
    expect((await visit("/discover", { peerIp: "203.0.113.9" })).status).toBe(429);
    expect((await visit("/discover", { peerIp: "203.0.113.10" })).status).toBe(200);
  });

  it("leaves pictures and what the login page needs alone", async () => {
    const recipe = await createRecipe(app, owner, { visibility: "public" });
    await useUp();
    expect((await visit(`/images/recipes/${recipe.id}/cover-thumb`)).status).toBe(404);
    expect((await visit("/instance")).status).toBe(200);
  });

  it("does not count or stop signed-in people and API keys at the same address", async () => {
    const { secret } = createApiKey(test.ctx.db, owner.id, { name: "Script", scopes: ["recipes:read"] });
    await useUp({ cookie: owner.cookie });
    await useUp({ headers: { authorization: `Bearer ${secret}` } });
    await useUp();
    expect((await visit("/discover")).status).toBe(429);
    expect((await visit("/discover", { cookie: owner.cookie })).status).toBe(200);
  });

  it("is off with auth.rate_limit.enabled", async () => {
    test.cleanup();
    await start({ RISU_AUTH_RATE_LIMIT_ENABLED: "false" });
    await useUp();
    expect((await visit("/discover")).status).toBe(200);
  });
});
