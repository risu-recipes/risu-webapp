import { afterEach, describe, expect, it } from "bun:test";
import { createApp } from "../../app";
import { createTestUser, request } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { operationIdOf } from "./buildDocument";
import { routeKey } from "./routeDoc";
import { ignoredRoutes, routeRegistry } from "./routeRegistry";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test?.cleanup();
});

/** Every method and path the app answers, without the middleware (`ALL`) and the HEAD and OPTIONS Hono adds */
function appRoutes(env: Record<string, string> = {}): string[] {
  test = createTestContext(env);
  const keys = createApp(test.ctx).routes.filter((route) => !["ALL", "HEAD", "OPTIONS"].includes(route.method)).map((route) => routeKey(route.method, route.path));
  return [...new Set(keys)];
}

describe("route registry", () => {
  it("lists every route of the app (or names it in the ignore list)", () => {
    const missing = appRoutes().filter((key) => !routeRegistry.some((route) => routeKey(route.method, route.path) === key) && !(key in ignoredRoutes));
    expect(missing).toEqual([]);
  });

  it("only marks a body optional when its schema takes an empty one", () => {
    const optional = routeRegistry.filter((route) => route.bodyOptional);
    expect(optional.length).toBeGreaterThan(0);
    for (const route of optional) {
      expect(route.body !== undefined && route.body !== "image" && route.body.safeParse({}).success, routeKey(route.method, route.path)).toBe(true);
    }
  });

  it("lists no route the app does not have", () => {
    const present = new Set(appRoutes());
    const gone = routeRegistry.map((route) => routeKey(route.method, route.path)).filter((key) => !present.has(key));
    expect(gone).toEqual([]);
  });

  it("ignores only routes that exist", () => {
    const present = new Set(appRoutes());
    expect(Object.keys(ignoredRoutes).filter((key) => !present.has(key))).toEqual([]);
  });

  it("has no route twice and no duplicate operation id", () => {
    const keys = routeRegistry.map((route) => routeKey(route.method, route.path));
    expect(new Set(keys).size).toBe(keys.length);
    const ids = routeRegistry.map(operationIdOf);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only documents routes under /api/v1", () => {
    expect(routeRegistry.filter((route) => !route.path.startsWith("/api/v1/"))).toEqual([]);
  });

  it("keeps visitors out of session routes and plain users out of admin routes, as each entry says", async () => {
    test = createTestContext({ RISU_DEFAULTS_PUBLIC_CONTENT: "true", RISU_WEBHOOKS_ENABLED: "true" });
    const app = createApp(test.ctx);
    // The first user is the admin, so the second one is a plain user
    await createTestUser(test.ctx);
    const user = await createTestUser(test.ctx);
    const mismatches: string[] = [];
    for (const route of routeRegistry.filter((entry) => entry.auth === "session" || entry.auth === "admin")) {
      const path = route.path.replace(/:\w+/g, "x1");
      const body = ["POST", "PUT", "PATCH"].includes(route.method) && route.body !== "image" ? {} : undefined;
      const visitor = await request(app, path, { method: route.method, body });
      // A missing route (404) keeps visitors out as well
      if (visitor.status !== 401 && visitor.status !== 404) {
        mismatches.push(`${routeKey(route.method, route.path)}: visitor got ${visitor.status}`);
      }
      if (route.auth === "admin") {
        const plain = await request(app, path, { method: route.method, body, cookie: user.cookie });
        if (plain.status !== 403) {
          mismatches.push(`${routeKey(route.method, route.path)}: user got ${plain.status}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});
