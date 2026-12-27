import type { MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { errorResponse } from "./errors";

/** File uploads have their own limit */
export const maxJsonBodyBytes = 1024 * 1024;

/** Auth requests are tiny and open to anyone */
export const maxAuthBodyBytes = 64 * 1024;

/** 413 over `maxBytes`; otherwise Bun reads up to 128 MB */
export function jsonBodyLimit(maxBytes: number) {
  return bodyLimit({
    maxSize: maxBytes,
    onError: (c) => errorResponse(c, 413, { error: "payload_too_large", message: `The request body is larger than ${maxBytes >= 1024 * 1024 ? `${maxBytes / 1024 / 1024} MB` : `${maxBytes / 1024} KB`}` }),
  });
}

/** Skips POSTs to `exact` (they limit themselves); pictures over `imageMaxMb` get `image_too_large` */
export function limitOtherBodies(maxBytes: number, exact: readonly string[], imageMaxMb?: number): MiddlewareHandler {
  const limit = jsonBodyLimit(maxBytes);
  const imageLimit = imageMaxMb === undefined
    ? limit
    : bodyLimit({
        maxSize: imageMaxMb * 1024 * 1024,
        onError: (c) => errorResponse(c, 413, { error: "image_too_large", message: `The file is larger than ${imageMaxMb} MB` }),
      });
  return (c, next) => {
    if (c.req.method === "POST" && exact.includes(c.req.path)) {
      return next();
    }
    return c.req.header("content-type")?.toLowerCase().startsWith("image/") ? imageLimit(c, next) : limit(c, next);
  };
}

/** `c.req.json()` parses any body, so these types count as JSON */
export function isJsonLikeBody(contentType: string | undefined): boolean {
  const type = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "" || type.startsWith("text/") || type === "application/json" || type.endsWith("+json");
}

/** JSON, text and untyped bodies only. `skip` covers subpaths; `skipPost` only the exact path, not `/run` */
export function limitJsonBodies(maxBytes: number, skip: readonly string[] = [], skipPost: readonly string[] = []): MiddlewareHandler {
  const limit = jsonBodyLimit(maxBytes);
  const skipped = (method: string, path: string) => skip.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)) || (method === "POST" && skipPost.includes(path));
  return (c, next) => (isJsonLikeBody(c.req.header("content-type")) && !skipped(c.req.method, c.req.path) ? limit(c, next) : next());
}
