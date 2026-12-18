import { existsSync, statSync } from "node:fs";
import { join, normalize, sep } from "node:path";

export interface WebFile {
  path: string;
  /** What to send as Content-Type, taken from the file without .br/.gz */
  type: string;
  headers: Record<string, string>;
}

// Vite names built files <name>-<8 character hash>.<ext>, so their content never changes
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

/** The file inside `root` for a URL path, or undefined (also for paths that climb out of root) */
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

/** Picks a precompressed copy (.br, then .gz) the client accepts, if the build has one */
export function pickEncoding(path: string, acceptEncoding: string): { path: string; encoding?: "br" | "gzip" } {
  const accepted = acceptEncoding.split(",").map((part) => part.trim().split(";")[0]);
  if (accepted.includes("br") && isFile(`${path}.br`)) {
    return { path: `${path}.br`, encoding: "br" };
  }
  if (accepted.includes("gzip") && isFile(`${path}.gz`)) {
    return { path: `${path}.gz`, encoding: "gzip" };
  }
  return { path };
}

/** Whether a missing path should show the app (a page navigation) rather than a 404 */
export function isAppRoute(urlPath: string, accept: string): boolean {
  return accept.includes("text/html") && !urlPath.startsWith("/assets/");
}
