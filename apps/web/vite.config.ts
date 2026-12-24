import process from "node:process";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { brandingHtml } from "./scripts/brandingHtml";
import { precompress } from "./scripts/precompress";
import { webManifest } from "./scripts/webManifest";

/** The oldest browsers the app runs in (Firefox: what Tailwind needs); named in the README, so change both */
const oldestBrowsers = ["chrome111", "edge111", "firefox128", "safari16.4"];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss(), brandingHtml(), webManifest(), precompress()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) }, // also in tsconfig.json and vitest.config.ts
      dedupe: ["react", "react-dom"], // better-auth/react gets no React of its own (see .pnpmfile.cjs), so it takes this app's
    },
    build: { target: oldestBrowsers },
    server: {
      // The API runs as its own process in development
      proxy: { "/api": env.API_PROXY_TARGET || "http://localhost:3000" },
    },
  };
});
