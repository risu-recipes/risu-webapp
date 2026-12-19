import type { Context } from "hono";
import type { AppContext } from "../context";
import { createHash } from "node:crypto";
import { branding } from "@risu/shared/branding";
import { etagMatches } from "../lib/http/etag";
import { buildDocument } from "../lib/openapi/buildDocument";
import { renderDocsPage } from "../lib/openapi/docsPage";
import { routeRegistry } from "../lib/openapi/routeRegistry";
import { appVersion } from "../lib/version";

/** The page is static HTML with inline styles: nothing else may load, frame it or be submitted from it */
const docsPageHeaders = {
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "X-Content-Type-Options": "nosniff",
};

/** The document only depends on the code, so it is built once; clients may keep it for an hour */
export function createOpenApi(ctx: AppContext) {
  const document = buildDocument(routeRegistry, { title: branding.name, version: appVersion, publicUrl: ctx.config.server.public_url });
  const json = JSON.stringify(document);
  const etag = `"${createHash("sha1").update(json).digest("hex")}"`;
  const html = renderDocsPage(document);

  return {
    spec: (c: Context) => {
      const headers = { "Cache-Control": "public, max-age=3600", "ETag": etag };
      if (etagMatches(c.req.header("if-none-match"), etag)) {
        return c.body(null, 304, headers);
      }
      return c.body(json, 200, { ...headers, "Content-Type": "application/json; charset=UTF-8" });
    },
    docs: (c: Context) => c.html(html, 200, { "Cache-Control": "public, max-age=3600", ...docsPageHeaders }),
  };
}
