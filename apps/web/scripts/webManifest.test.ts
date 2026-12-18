import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { branding } from "@risu/shared/branding";
import { describe, expect, it } from "vitest";
import { buildManifest } from "./webManifest";

describe("buildManifest", () => {
  const manifest = buildManifest();

  it("makes the app installable as a standalone app", () => {
    expect(manifest.name).toBe(branding.name);
    expect(manifest.short_name).toBe(branding.shortName);
    expect(manifest.display).toBe("standalone");
  });

  it("starts relative to where the app is served, so any path works", () => {
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
  });

  it("has icons of 192 and 512 pixels, any and maskable, that exist", () => {
    expect(manifest.icons.map((icon) => `${icon.sizes} ${icon.purpose}`).sort()).toEqual(["192x192 any", "192x192 maskable", "512x512 any", "512x512 maskable"]);
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(__dirname, "../public", icon.src))).toBe(true);
    }
  });

  it("has the dark page background as its colours", () => {
    expect(manifest.theme_color).toBe("#131210");
    expect(manifest.background_color).toBe("#131210");
  });
});
