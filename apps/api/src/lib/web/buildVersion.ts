import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appVersion } from "../version";

/**
 * Tells one build of the app from another: the release, and with a built web app a short hash of its index.html, which
 * names every script by its content. Two builds of the same release differ, a restart of the same one does not.
 */
export function buildVersion(webDir: string | undefined): string {
  if (!webDir) return appVersion;
  const hash = createHash("sha256").update(readFileSync(join(webDir, "index.html"))).digest("hex");
  return `${appVersion}+${hash.slice(0, 12)}`;
}
