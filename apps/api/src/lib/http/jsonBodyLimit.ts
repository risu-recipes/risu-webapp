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

/**
 * `jsonBodyLimit` for every body except a POST to one of `exact` (the import upload, which reads its body itself with
 * a higher limit). The server's own `maxRequestBodySize` is as high as that route needs, so this keeps the rest lower.
 * Pictures (`image/*` bodies) stop at `imageMaxMb` with the answer of the picture uploads, `image_too_large`.
 */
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

/** Whether a body of this content type may end up in `c.req.json()`, which parses whatever it is given */
export function isJsonLikeBody(contentType: string | undefined): boolean {
  const type = contentType?.split(";")[0]?.trim().toLowerCase() ?? "";
  return type === "" || type.startsWith("text/") || type === "application/json" || type.endsWith("+json");
}

/**
 * `jsonBodyLimit` for JSON (and untyped or text) bodies only, so file uploads keep their own limits. Routes under
 * `skip` (and everything below them) read their bodies themselves, as does a POST to exactly one of `skipPost` (the
 * import upload: its `/run` below it is plain JSON and keeps the limit).
 */
export function limitJsonBodies(maxBytes: number, skip: readonly string[] = [], skipPost: readonly string[] = []): MiddlewareHandler {
  const limit = jsonBodyLimit(maxBytes);
  const skipped = (method: string, path: string) => skip.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)) || (method === "POST" && skipPost.includes(path));
  return (c, next) => (isJsonLikeBody(c.req.header("content-type")) && !skipped(c.req.method, c.req.path) ? limit(c, next) : next());
}
