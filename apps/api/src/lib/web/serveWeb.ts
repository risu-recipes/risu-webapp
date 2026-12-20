import type { MiddlewareHandler } from "hono";
import { readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { webContentSecurityPolicy } from "./contentSecurityPolicy";
import { cacheControl, isAppRoute, pickEncoding, resolveWebFile } from "./webFiles";

// The app is never meant to be framed (the consent page for AI apps least of all), and no file should be sniffed
// into another type. `frame-ancestors` is the modern form of X-Frame-Options; browsers that know it ignore the other.
const fixedHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

/**
 * Serves the built web app from `webDir`: files as they are, and index.html for
 * app routes so the router can take over on a reload. Never answers /api, which
 * stays with the API (its 404s are JSON).
 */
export function serveWeb(webDir: string): MiddlewareHandler {
  const root = resolve(webDir);
  const indexPath = join(root, "index.html");
  // Read once: the hash of the inline theme script depends on the built index.html
  const securityHeaders = { ...fixedHeaders, "Content-Security-Policy": webContentSecurityPolicy(readFileSync(indexPath, "utf8")) };

  function respond(path: string, acceptEncoding: string, extraHeaders: Record<string, string> = {}): Response {
    const picked = pickEncoding(path, acceptEncoding);
    const headers: Record<string, string> = {
      "Content-Type": Bun.file(path).type,
      "Cache-Control": cacheControl(relative(root, path).split("\\").join("/")),
      "Vary": "Accept-Encoding",
      ...securityHeaders,
      ...extraHeaders,
    };
    if (picked.encoding) {
      headers["Content-Encoding"] = picked.encoding;
    }
    return new Response(Bun.file(picked.path), { headers });
  }

  return async (c, next) => {
    const urlPath = new URL(c.req.url).pathname;
    if (urlPath === "/api" || urlPath.startsWith("/api/")) {
      return next();
    }
    const acceptEncoding = c.req.header("Accept-Encoding") ?? "";
    const file = resolveWebFile(root, urlPath);
    if (file) {
      return respond(file, acceptEncoding);
    }
    if (isAppRoute(urlPath, c.req.header("Accept") ?? "")) {
      // A share link page is a secret; search engines that find one must not list it
      return respond(indexPath, acceptEncoding, urlPath.startsWith("/s/") ? { "X-Robots-Tag": "noindex, nofollow" } : {});
    }
    return next();
  };
}
