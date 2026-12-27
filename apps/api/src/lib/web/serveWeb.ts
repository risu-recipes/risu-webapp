import type { MiddlewareHandler } from "hono";
import { readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { webContentSecurityPolicy } from "./contentSecurityPolicy";
import { cacheControl, isAppRoute, pickEncoding, resolveWebFile } from "./webFiles";

// Never framed, never sniffed. `frame-ancestors` supersedes X-Frame-Options.
const fixedHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

/** Never answers /api */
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
