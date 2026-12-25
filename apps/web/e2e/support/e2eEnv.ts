import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

// Parallel checkouts can run e2e side by side with their own RISU_E2E_PORT
export const E2E_PORT = Number(process.env.RISU_E2E_PORT) || 3100;
/** Where specs serve fixture pages from, next to the app's own port */
export const E2E_FIXTURE_PORT = Number(process.env.RISU_E2E_FIXTURE_PORT) || E2E_PORT + 1;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/**
 * Playwright starts the web server before the global setup runs, so the data folder
 * must exist when the config is read. The variable carries the path to the workers
 * and to the global teardown, which removes the folder.
 */
export function e2eDataDir(): string {
  process.env.RISU_E2E_DATA_DIR ??= mkdtempSync(path.join(tmpdir(), "risu-e2e-"));
  return process.env.RISU_E2E_DATA_DIR;
}

export function e2eApiEnv(): Record<string, string> {
  return {
    RISU_SERVER_PORT: String(E2E_PORT),
    RISU_SERVER_PUBLIC_URL: E2E_BASE_URL,
    RISU_SERVER_WEB_DIR: path.resolve(import.meta.dirname, "../../dist"),
    RISU_STORAGE_DATA_DIR: e2eDataDir(),
    // Every spec signs in a few times from the same address within a minute
    RISU_AUTH_RATE_LIMIT_ENABLED: "false",
    // The webhook spec sends to a receiver on 127.0.0.1
    RISU_WEBHOOKS_ALLOW_PRIVATE_TARGETS: "true",
    // The recipe import spec reads a page from a local server
    RISU_RECIPES_IMPORT_ALLOW_PRIVATE_TARGETS: "true",
    // The communities spec connects this server with a second one on localhost
    RISU_COMMUNITIES_ALLOW_INSECURE_TARGETS: "true",
  };
}
