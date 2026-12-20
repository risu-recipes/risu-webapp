import type { MiddlewareHandler } from "hono";
import { createHash } from "node:crypto";

/** The sha256 source of every inline script in the page, so the small theme script runs and nothing injected does */
export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    const attributes = match[1] ?? "";
    if (/\ssrc\s*=/i.test(attributes) || match[2]!.trim() === "") {
      continue;
    }
    hashes.push(`'sha256-${createHash("sha256").update(match[2]!).digest("base64")}'`);
  }
  return hashes;
}

/** Ingredient pictures come from TheMealDB (apps/web/src/pages/recipe/ingredientList/utils/getIngredientImage.ts) */
const ingredientImageHost = "https://www.themealdb.com";

/**
 * The policy of the web app: our own scripts and the inline ones of index.html (by hash), our own API, pictures
 * (also data: and blob: ones, and the ingredient pictures of TheMealDB), fonts and styles. Inline styles stay allowed because HeroUI and React Aria set
 * them at run time. Nothing may be framed, embedded or sent to another site.
 */
export function webContentSecurityPolicy(indexHtml: string): string {
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...inlineScriptHashes(indexHtml)].join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${ingredientImageHost}`,
    "font-src 'self' data:",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const hstsValue = "max-age=31536000";

/**
 * HSTS makes browsers refuse plain http for this host from then on, so it is only sent when the instance is
 * known to be served over https: the public URL is https, or this very request came in over https. A
 * self-hosted instance on plain http never gets it.
 */
export function strictTransportSecurity(publicUrl: string): MiddlewareHandler {
  const publicIsHttps = new URL(publicUrl).protocol === "https:";
  return async (c, next) => {
    await next();
    if (publicIsHttps || new URL(c.req.url).protocol === "https:") {
      c.res.headers.set("Strict-Transport-Security", hstsValue);
    }
  };
}
