import path from "node:path";
import process from "node:process";
import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, e2eApiEnv } from "./e2e/support/e2eEnv";

// Locally the system Chromium is used; CI installs Playwright's own
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
const launchOptions = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  // Both projects share one server and its data; the flow spec sets the instance up once
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // The app is phone-first
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
  ],
  // The real API serving the built web app, as in the Docker image
  webServer: {
    command: "pnpm --filter @risu/web build && bun src/index.ts",
    cwd: path.resolve(import.meta.dirname, "../api"),
    url: `${E2E_BASE_URL}/api/v1/health`,
    env: e2eApiEnv(),
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
