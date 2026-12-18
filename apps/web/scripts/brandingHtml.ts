import type { Plugin } from "vite";
import { branding } from "@risu/shared/branding";

/** Fills the %APP_NAME% and %APP_DESCRIPTION% placeholders of index.html. */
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
