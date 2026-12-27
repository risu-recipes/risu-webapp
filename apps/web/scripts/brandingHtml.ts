import type { Plugin } from "vite";
import { branding } from "@risu/shared/branding";

export function withBranding(html: string): string {
  return html
    .replaceAll("%APP_NAME%", branding.name)
    .replaceAll("%APP_DESCRIPTION%", branding.description);
}

export function brandingHtml(): Plugin {
  return {
    name: "branding-html",
    transformIndexHtml: withBranding,
  };
}
