import { afterEach, describe, expect, it } from "bun:test";
import { createApp } from "../../app";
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
});
