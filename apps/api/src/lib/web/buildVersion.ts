import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appVersion } from "../version";

/** Release plus a hash of index.html, so two builds of the same release differ but a restart does not */
export function buildVersion(webDir: string | undefined): string {
  if (!webDir) return appVersion;
  const hash = createHash("sha256").update(readFileSync(join(webDir, "index.html"))).digest("hex");
  return `${appVersion}+${hash.slice(0, 12)}`;
}
