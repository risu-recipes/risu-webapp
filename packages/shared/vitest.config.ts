import process from "node:process";
import { defineConfig } from "vitest/config";

// A zone far from UTC, with daylight saving: code that assumes UTC fails here instead of at a user
process.env.TZ = "Pacific/Auckland";

export default defineConfig({
  test: { globals: true },
});
