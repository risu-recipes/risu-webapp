import process from "node:process";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";

// A zone far from UTC, with daylight saving: code that assumes UTC fails here instead of at a user. Set before the workers start, so they inherit it.
process.env.TZ = "Pacific/Auckland";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/setupTests.ts"],
    globals: true,
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
