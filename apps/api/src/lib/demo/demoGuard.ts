import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../auth/types";

const message = "This is a demo, you can't do that.";

const readingMethods = new Set(["GET", "HEAD", "OPTIONS"]);
/** Reads too costly to offer to anyone who knows the public login */
const refusedReads = new Set(["/api/v1/me/export", "/api/v1/me/export/check"]);
/** Signing in and out, and two POSTs that only read */
const allowedWrites = new Set([
  "POST /api/auth/sign-in/email",
  "POST /api/auth/sign-out",
  "POST /api/v1/recipes/batch/read",
  "POST /api/v1/meal-plan/rules/preview",
]);

/** Refuses by default, so a new route cannot be forgotten. 409: the web app takes 401 and 403 for an ended session */
export function refuseDemoWrites(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const { method, path } = c.req;
    const allowed = readingMethods.has(method) ? !refusedReads.has(path) : allowedWrites.has(`${method} ${path}`);
    if (allowed) {
      return next();
    }
    // Better Auth's web client passes on only `code` and `message`
    return c.json(path.startsWith("/api/auth/") ? { code: "demo_read_only", message } : { error: "demo_read_only", message }, 409);
  };
}
