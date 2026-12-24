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
  // Both projects share one server and its data; the setup project sets the instance up once, before them
  fullyParallel: false,
  workers: 1,
  // A test that passes on a retry is listed by the flaky reporter, since the summary alone would only count it
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }], ["./e2e/support/flakyReporter.ts"]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: E2E_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Creates the administrator of the fresh instance; every other project waits for it, so a spec also runs alone
    { name: "setup", testMatch: /.*\.setup\.ts/, use: { ...devices["Pixel 7"], launchOptions } },
    // The app is phone-first: a spec runs here unless it says otherwise
    { name: "mobile", testIgnore: [/.*\.setup\.ts/, "desktop.spec.ts"], dependencies: ["setup"], use: { ...devices["Pixel 7"], launchOptions } },
    // Only tests tagged @desktop; those outside desktop.spec.ts run on both
    { name: "desktop", grep: /@desktop/, testIgnore: /.*\.setup\.ts/, dependencies: ["setup"], use: { ...devices["Desktop Chrome"], launchOptions } },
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
