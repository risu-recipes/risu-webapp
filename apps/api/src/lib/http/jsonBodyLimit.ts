import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { errorResponse } from "./errors";

/** No JSON body of ours comes near this; file uploads are not JSON and stop at their own limit */
export const maxJsonBodyBytes = 1024 * 1024;

/** Sign-in, sign-up and the other Better Auth requests are tiny; they are open to anyone, so they get less */
export const maxAuthBodyBytes = 64 * 1024;

/** Refuses a request body over `maxBytes` with 413; without it Bun reads bodies of up to 128 MB */
export function jsonBodyLimit(maxBytes: number) {
  return bodyLimit({
    maxSize: maxBytes,
    onError: (c) => errorResponse(c, 413, { error: "payload_too_large", message: `The request body is larger than ${maxBytes >= 1024 * 1024 ? `${maxBytes / 1024 / 1024} MB` : `${maxBytes / 1024} KB`}` }),
  });
}

/** Whether a body of this content type may end up in `c.req.json()`, which parses whatever it is given */
export function isJsonLikeBody(contentType: string | undefined): boolean {
  const type = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "" || type.startsWith("text/") || type === "application/json" || type.endsWith("+json");
}

/**
 * `jsonBodyLimit` for JSON (and untyped or text) bodies only, so file uploads keep their own limits. Routes under
 * `skip` read their bodies themselves.
 */
export function limitJsonBodies(maxBytes: number, skip: readonly string[] = []): MiddlewareHandler {
  const limit = jsonBodyLimit(maxBytes);
  const skipped = (path: string) => skip.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  return (c, next) => (isJsonLikeBody(c.req.header("content-type")) && !skipped(c.req.path) ? limit(c, next) : next());
}
