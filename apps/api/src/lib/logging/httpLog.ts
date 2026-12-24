import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";
import type { Logger } from "./logger";
import { routePath } from "hono/route";

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * The values of a route pattern's parameters in a path (`/users/:id/ban` and `/users/u1/ban` give `{ id: "u1" }`).
 * A middleware cannot ask Hono for the params of the handler that ran after it, so they are read from the path.
 */
export function paramsOf(pattern: string, path: string): Record<string, string> {
  const names = pattern.split("/");
  const values = path.split("/");
  const params: Record<string, string> = {};
  names.forEach((name, index) => {
    const value = values[index];
    if (name.startsWith(":") && value) {
      params[name.slice(1).replace(/\{.*\}$/, "")] = safeDecode(value);
    }
  });
  return params;
}

/**
 * Requests that come on a timer: the container's health check (every 30 s) and the logs page refreshing itself. At
 * debug they would push everything else out of the kept entries, and the logs page would mostly show itself.
 */
function isPolling(method: string, path: string): boolean {
  return path === "/api/v1/health" || (method === "GET" && path === "/api/v1/admin/logs");
}

/**
 * One debug line per request. The route pattern stands in for the path, which can carry tokens (share links,
 * reset links, calendar feeds), and the query string is left out for the same reason.
 */
export function logRequests(log: Logger): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (isPolling(c.req.method, c.req.path)) {
      return next();
    }
    const started = Date.now();
    await next();
    log.debug("http", `${c.req.method} ${routePath(c, -1)}`, { status: c.res.status, durationMs: Date.now() - started, ip: c.get("clientIp") });
  };
}

/** Every change an admin made through the REST API: who, which route, on what id. Mounted behind `requireAdmin` */
export function logAdminActions(log: Logger): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    await next();
    if (readMethods.has(c.req.method) || c.res.status >= 400) {
      return;
    }
    const route = routePath(c, -1);
    const key = c.get("apiKey");
    const params = paramsOf(route, c.req.path);
    const targetId = params.id ?? params.name;
    log.info("admin", `Admin action: ${c.req.method} ${route}`, {
      actorId: c.get("user")?.id,
      ...(key ? { via: "api_key", keyId: key.id } : { via: "session" }),
      ...(targetId ? { targetId } : {}),
      status: c.res.status,
    });
  };
}
