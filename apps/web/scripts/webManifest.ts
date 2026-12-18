import type { Plugin } from "vite";
import { branding } from "@risu/shared/branding";

const MANIFEST_PATH = "/manifest.webmanifest";

/**
 * The app manifest, so browsers can install the app. Name and description come from the branding.
 * Paths are relative, so it works wherever the app is served from. The theme colours are the
 * dark page background; index.html has the light one for the browser bar and `useThemeColor`
 * follows the chosen theme.
 */
export function buildManifest() {
  return {
    id: "./",
    name: branding.name,
    short_name: branding.shortName,
    description: branding.description,
    start_url: "./",
    scope: "./",
    display: "standalone",
    theme_color: "#131210",
    background_color: "#131210",
    // "any" icons are the rounded tile; maskable ones fill the square and keep the head inside the safe circle
    icons: [
      { src: "logo192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "logo512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "logo-maskable192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "logo-maskable512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

const manifestJson = () => JSON.stringify(buildManifest(), null, 2);

export function webManifest(): Plugin {
  return {
    name: "web-manifest",
    configureServer(server) {
      server.middlewares.use(MANIFEST_PATH, (_request, response) => {
        response.setHeader("Content-Type", "application/manifest+json");
        response.end(manifestJson());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: MANIFEST_PATH.slice(1), source: manifestJson() });
    },
  };
}
