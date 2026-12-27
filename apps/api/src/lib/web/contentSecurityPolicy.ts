import { createHash } from "node:crypto";

/** Lets the inline theme script run, nothing injected */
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

const ingredientImageHost = "https://www.themealdb.com";

/**
 * Allows our own scripts (inline ones by hash), our API, and images (also data:, blob: and TheMealDB). Inline
 * styles stay allowed because HeroUI and React Aria set them at run time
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
