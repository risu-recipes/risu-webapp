import type { ZodType } from "zod";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * Who may call a route with a session (API keys follow the table in lib/apiKeys/access.ts, which the document reads):
 * `none` needs no login, `optional` answers visitors too (public content), `session` needs a signed-in user, `admin` an admin
 */
export type RouteAuth = "none" | "optional" | "session" | "admin";

export interface RouteOptions {
  description?: string;
  /** Query string; every key becomes a parameter */
  query?: ZodType;
  /** JSON body, `image` for a raw image upload (the bytes are the body), or `file` for any other raw file */
  body?: ZodType | "image" | "file";
  /** The JSON body may be left out entirely (every field is optional and the route reads a missing body as `{}`) */
  bodyOptional?: boolean;
  /** Main success shape; without one the answer is described as a plain JSON object */
  response?: ZodType;
  /** What a non-JSON success answers with, e.g. `image/*` */
  contentType?: string;
  /** Success status; the default is 200, and 204 for DELETE without a `response` */
  status?: number;
  /** Answers 429 with `Retry-After` over a limit (routes an API key reaches get it anyway, for the per-key limit) */
  rateLimited?: boolean;
  /** The config switch that can turn the route off; it then answers 404 */
  feature?: "api.enabled" | "webhooks.enabled" | "communities.enabled";
}

export interface RouteDoc extends RouteOptions {
  method: HttpMethod;
  /** Hono style, e.g. `/api/v1/recipes/:id` */
  path: string;
  summary: string;
  tag: string;
  auth: RouteAuth;
}

type Add = (path: string, summary: string, auth: RouteAuth, options?: RouteOptions) => RouteDoc;

/** Short builders for one tag's routes, so the registry files stay a flat list */
export function tagged(tag: string): Record<"get" | "post" | "put" | "patch" | "delete", Add> {
  const make = (method: HttpMethod): Add => (path, summary, auth, options = {}) => ({ method, path, summary, tag, auth, ...options });
  return { get: make("GET"), post: make("POST"), put: make("PUT"), patch: make("PATCH"), delete: make("DELETE") };
}

export function routeKey(method: string, path: string): string {
  return `${method} ${path}`;
}
