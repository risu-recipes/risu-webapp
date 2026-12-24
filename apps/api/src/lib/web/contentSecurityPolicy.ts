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

/** Ingredient pictures come from TheMealDB (apps/web/src/utils/foods/getIngredientImage.ts) */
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
