import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

// Parallel checkouts can run e2e side by side with their own RISU_E2E_PORT
export const E2E_PORT = Number(process.env.RISU_E2E_PORT) || 3100;
export const E2E_FIXTURE_PORT = Number(process.env.RISU_E2E_FIXTURE_PORT) || E2E_PORT + 1;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/** The web server starts before global setup, so create the folder at config read; the variable passes it on */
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
    // Specs sign in repeatedly from one address
    RISU_AUTH_RATE_LIMIT_ENABLED: "false",
    // The webhook spec sends to a receiver on 127.0.0.1
    RISU_WEBHOOKS_ALLOW_PRIVATE_TARGETS: "true",
    // The recipe import spec reads a page from a local server
    RISU_RECIPES_IMPORT_ALLOW_PRIVATE_TARGETS: "true",
    // The communities spec connects this server with a second one on localhost
    RISU_COMMUNITIES_ALLOW_INSECURE_TARGETS: "true",
    // The recipe source spec offers its recipes on 127.0.0.1
    RISU_SOURCES_ALLOW_INSECURE_TARGETS: "true",
  };
}
