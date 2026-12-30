import type { ZodType } from "zod";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/** API keys follow lib/apiKeys/access.ts. `optional` also answers visitors. */
export type RouteAuth = "none" | "optional" | "session" | "admin";

export interface RouteOptions {
  description?: string;
  /** Query string; every key becomes a parameter */
  query?: ZodType;
  /** `image` and `file` are raw bytes as the body, `form` is `multipart/form-data` with `text` and `files` */
  body?: ZodType | "image" | "file" | "form";
  /** A missing body reads as `{}` */
  bodyOptional?: boolean;
  /** Main success shape; without one the answer is described as a plain JSON object */
  response?: ZodType;
  /** What a non-JSON success answers with, e.g. `image/*` */
  contentType?: string;
  /** Default 200; 204 for DELETE without a `response` */
  status?: number;
  /** 429 with `Retry-After` (API key routes get it anyway) */
  rateLimited?: boolean;
  /** When switched off the route answers 404 */
  feature?: "api.enabled" | "webhooks.enabled" | "communities.enabled";
}

export interface RouteDoc extends RouteOptions {
  method: HttpMethod;
  path: string;
  summary: string;
  tag: string;
  auth: RouteAuth;
}

type Add = (path: string, summary: string, auth: RouteAuth, options?: RouteOptions) => RouteDoc;

export function tagged(tag: string): Record<"get" | "post" | "put" | "patch" | "delete", Add> {
  const make = (method: HttpMethod): Add => (path, summary, auth, options = {}) => ({ method, path, summary, tag, auth, ...options });
  return { get: make("GET"), post: make("POST"), put: make("PUT"), patch: make("PATCH"), delete: make("DELETE") };
}

export function routeKey(method: string, path: string): string {
  return `${method} ${path}`;
}
