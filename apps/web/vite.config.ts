import process from "node:process";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { brandingHtml } from "./scripts/brandingHtml";
import { precompress } from "./scripts/precompress";
import { webManifest } from "./scripts/webManifest";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react(), tailwindcss(), brandingHtml(), webManifest(), precompress()],
    server: {
      // The API runs as its own process in development
      proxy: { "/api": env.API_PROXY_TARGET || "http://localhost:3000" },
    },
  };
});
