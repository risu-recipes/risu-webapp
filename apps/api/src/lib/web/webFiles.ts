import { existsSync, statSync } from "node:fs";
import { join, normalize, sep } from "node:path";
import { acceptsEncoding } from "../http/compression";

// Vite hashed names, so content never changes
const hashedAsset = /^assets\/.+-[\w-]{8}\.\w+$/;

export function cacheControl(relativePath: string): string {
  if (relativePath === "index.html") {
    return "no-cache";
  }
  return hashedAsset.test(relativePath) ? "public, max-age=31536000, immutable" : "public, max-age=3600";
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

/** Undefined also for paths climbing out of root */
export function resolveWebFile(root: string, urlPath: string): string | undefined {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
  if (decoded.includes("\0")) {
    return undefined;
  }
  const path = normalize(join(root, decoded === "/" ? "index.html" : decoded));
  return path.startsWith(root + sep) && isFile(path) ? path : undefined;
}

export function pickEncoding(path: string, acceptEncoding: string): { path: string; encoding?: "br" | "gzip" } {
  if (acceptsEncoding(acceptEncoding, "br") && isFile(`${path}.br`)) {
    return { path: `${path}.br`, encoding: "br" };
  }
  if (acceptsEncoding(acceptEncoding, "gzip") && isFile(`${path}.gz`)) {
    return { path: `${path}.gz`, encoding: "gzip" };
  }
  return { path };
}

export function isAppRoute(urlPath: string, accept: string): boolean {
  return accept.includes("text/html") && !urlPath.startsWith("/assets/");
}
