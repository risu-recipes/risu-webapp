import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { describe, expect, it } from "vitest";
import { CATEGORY_TINT_KEYS, CATEGORY_TINTS, NEUTRAL_TINT_COLOR } from "../recipeUtils/categoryVisual";
import { contrastRatio, INK, inkOn, luminance, MIN_TEXT_CONTRAST, mixOklab } from "./contrast";

/** A custom property of a theme block in global.css, e.g. the light `--background`. */
function themeVar(theme: "light" | "dark", name: string, value = "#[\\da-f]{6}"): string {
  const start = css.indexOf(theme === "light" ? ":root,\n  .light," : ".dark,\n  [data-theme=\"dark\"] {");
  const block = css.slice(start, css.indexOf("\n  }", start));
  const found = new RegExp(`${name}:\\s*(${value})`, "i").exec(block)?.[1];
  if (!found) throw new Error(`${name} not found in the ${theme} theme`);
  return found;
}

// Vitest runs in apps/web
const css = readFileSync(resolve(process.cwd(), "src/styles/global.css"), "utf8");

const themes = ["light", "dark"] as const;
const tints = [...CATEGORY_TINT_KEYS.map((key) => [key, CATEGORY_TINTS[key].color] as const), ["neutral", NEUTRAL_TINT_COLOR] as const];

describe("contrast", () => {
  it("knows black, white and the ends of the scale", () => {
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#ffffff")).toBe(1);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#777777")).toBe(1);
  });

  it("picks white text on dark colours and dark text on light ones", () => {
    expect(inkOn("#1e3a8a")).toBe("light");
    expect(inkOn("#fde68a")).toBe("dark");
    expect(inkOn("#000000")).toBe("light");
    expect(inkOn("#ffffff")).toBe("dark");
  });

  it("mixes like color-mix in oklab", () => {
    expect(mixOklab("#336699", "#cc9933", 1)).toBe("#336699");
    expect(mixOklab("#336699", "#cc9933", 0)).toBe("#cc9933");
    expect(mixOklab("#000000", "#ffffff", 0.5)).toBe("#636363");
  });

  it("rejects colours that are not #rrggbb", () => {
    expect(() => luminance("red")).toThrow();
  });

  describe.each(themes)("%s theme", (theme) => {
    const foreground = themeVar(theme, "--foreground");
    const surfaces = ["--background", "--surface", "--surface-tertiary"].map((name) => themeVar(theme, name));

    it.each(["--nutrition-good", "--nutrition-warn"])("%s (nutrition highlights) reads on the surfaces and on its own soft chip", (name) => {
      const color = themeVar(theme, name);
      for (const surface of ["--background", "--surface", "--surface-secondary"].map((surface) => themeVar(theme, surface))) {
        expect(contrastRatio(color, surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
      // .have-missing-chip and .use-up-to-buy: color-mix(in oklab, var(--nutrition-*) 15%, transparent) on the card
      expect(contrastRatio(color, mixOklab(color, themeVar(theme, "--surface"), 0.15))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it("an unselected radio's ring (.activity-list, in --muted) stands out from the card and the field", () => {
      // WCAG 1.4.11: the boundary of a control needs 3:1 against what is next to it
      for (const surface of ["--surface", "--field-background"].map((name) => themeVar(theme, name))) {
        expect(contrastRatio(themeVar(theme, "--muted"), surface)).toBeGreaterThanOrEqual(3);
      }
    });

    it("muted text (the page footer's name and version, hints) reads on the page background", () => {
      expect(contrastRatio(themeVar(theme, "--muted"), themeVar(theme, "--background"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it.each(tints)("%s: the chosen text reads on the tint (selected category chip)", (_key, color) => {
      expect(contrastRatio(INK[inkOn(color)], color)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it.each(tints)("%s: the dark text of the selected chip, as set in global.css, reads on the tint", (_key, color) => {
      expect(inkOn(color)).toBe("dark");
      expect(contrastRatio(themeVar(theme, "--accent-foreground"), color)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it.each(tints)("%s: the selected chip's dark text also reads on its hover colour", (_key, color) => {
      // .tint-chip: color-mix(in oklab, var(--tint) 88%, white)
      expect(contrastRatio(INK.dark, mixOklab(color, "#ffffff", 0.88))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it.each(tints)("%s: tinted text and icons (labels, category icons) read on the surfaces and the photo placeholder", (_key, color) => {
      const share = Number.parseInt(themeVar(theme, "--tint-text-share", "\\d+%"), 10) / 100;
      const text = mixOklab(color, foreground, share);
      // .photo and .tint-tile: color-mix(in oklab, var(--tint) 22%, var(--surface-tertiary))
      const placeholder = mixOklab(color, themeVar(theme, "--surface-tertiary"), 0.22);
      for (const surface of [...surfaces, placeholder]) {
        expect(contrastRatio(text, surface)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
    });
  });

  describe.each(themes)("%s theme category pill", (theme) => {
    it("is tinted like the category tiles in global.css", () => {
      const rule = /\.category-pill\[data-tint\] \{([^}]*)\}/.exec(css)?.[1];
      expect(rule).toContain("color-mix(in oklab, var(--tint) 22%, var(--surface-tertiary))");
      expect(rule).toContain("color-mix(in oklab, var(--tint) var(--tint-text-share), var(--foreground))");
    });

    it.each(tints)("%s: the pill's name and icon read on the pill (shares of the day in the nutrition explanation)", (_key, color) => {
      const share = Number.parseInt(themeVar(theme, "--tint-text-share", "\\d+%"), 10) / 100;
      const text = mixOklab(color, themeVar(theme, "--foreground"), share);
      const pill = mixOklab(color, themeVar(theme, "--surface-tertiary"), 0.22);
      expect(contrastRatio(text, pill)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });
  });

  describe.each(themes)("%s theme accent", (theme) => {
    it("keeps the text on accent buttons readable", () => {
      expect(contrastRatio(themeVar(theme, "--accent-foreground"), themeVar(theme, "--accent"))).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    });

    it("keeps accent text, icons and links readable on the surfaces and on soft accent fills", () => {
      const accent = themeVar(theme, "--accent");
      const ink = theme === "dark" ? accent : themeVar(theme, "--accent-ink");
      const surfaces = ["--background", "--surface", "--surface-secondary"].map((name) => themeVar(theme, name));
      // A soft accent chip or button: 15% of the accent over a surface
      const soft = surfaces.slice(0, 2).map((surface) => mixOklab(accent, surface, 0.15));
      for (const background of [...surfaces, ...soft]) {
        expect(contrastRatio(ink, background)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
      }
    });
  });
});
