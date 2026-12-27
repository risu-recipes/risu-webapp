import process from "node:process";
import { defineConfig } from "vitest/config";

// Far from UTC with DST, to catch code assuming UTC
process.env.TZ = "Pacific/Auckland";

export default defineConfig({
  test: { globals: true },
});
