import type { Recipe, RecipeSource } from "../../../models/recipe";
import { formatNumber } from "../../../utils/numberUtils";
import { scalingOf } from "../../../utils/recipeUtils/ingredientAmount";
import { parseHttpUrl } from "../../../utils/recipeUtils/normalizeSources";

export type PrintLayout = "side" | "stacked";

/** The page margin (`@page` in print.css). The width is always A4's, the narrower of A4 and Letter. */
export const PRINT_MARGIN_MM = 15;
export const PRINT_WIDTH_MM = 210 - 2 * PRINT_MARGIN_MM;

export type PaperSize = "a4" | "letter";

const PAPER_HEIGHT_MM: Record<PaperSize, number> = { a4: 297, letter: 279.4 };

/** Regions whose printers default to Letter; everywhere else prints on A4. */
const LETTER_REGIONS = new Set(["US", "CA", "MX", "PH"]);

/** The paper the browser most likely prints on, guessed from the language's region (en-US is Letter, de-DE is A4). */
export function paperForLocale(locale: string | undefined): PaperSize {
  let region: string | undefined;
  try {
    region = locale ? new Intl.Locale(locale).maximize().region : undefined;
  } catch {
    region = undefined;
  }
  return region && LETTER_REGIONS.has(region) ? "letter" : "a4";
}

export function printHeightMm(paper: PaperSize): number {
  return PAPER_HEIGHT_MM[paper] - 2 * PRINT_MARGIN_MM;
}

const MM_PER_INCH = 25.4;
const CSS_PX_PER_INCH = 96;

export function mmToPx(mm: number): number {
  return (mm / MM_PER_INCH) * CSS_PX_PER_INCH;
}

/** The side column layout when the whole recipe fits on one page, else the stacked one that flows over pages. */
export function decidePrintLayout(sideHeightPx: number, pageHeightPx: number): PrintLayout {
  return sideHeightPx <= pageHeightPx ? "side" : "stacked";
}

export function printPageHeightPx(paper: PaperSize = paperForLocale(typeof navigator === "undefined" ? undefined : navigator.language)): number {
  return mmToPx(printHeightMm(paper));
}

/** What "Makes" shows: the servings now chosen, and the recipe's own amount when that differs ("scaled from"). A recipe without servings is scaled by a factor. */
export function printMakes(amountsTo: Recipe["amountsTo"], amountMultiplier: number): { count: number; text: string; unit: string; isFactor: boolean; scaledFrom?: string } | null {
  const { base, isFactor } = scalingOf(amountsTo);
  const scaled = Math.abs(amountMultiplier - 1) > 1e-9;
  if (isFactor) return scaled ? { count: amountMultiplier, text: formatNumber(amountMultiplier), unit: "", isFactor } : null;
  const count = base * amountMultiplier;
  return { count, text: formatNumber(count), unit: amountsTo.unit.trim(), isFactor, scaledFrom: scaled ? formatNumber(base) : undefined };
}

/** A source as "Name · host/path": the link without its protocol. */
export function printSourceText(source: RecipeSource): string {
  const url = parseHttpUrl(source.url) ? source.url.replace(/^https?:\/\//i, "").replace(/\/$/, "") : source.url;
  return [source.name, url].filter(Boolean).join(" · ");
}

/** Text as a CSS string, for `content` in the page margin boxes. */
export function cssString(text: string): string {
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, "\\\"").replace(/\s+/g, " ").trim()}"`;
}

/**
 * The running head of the stacked layout's later pages: the title on the left and what it makes and its time on the
 * right, in the page margin boxes (Chromium; other browsers leave it out). The first page has the full header instead.
 */
export function runningHeadCss(title: string, detail: string): string {
  return [
    `@page stacked { @top-left { content: ${cssString(title)}; } @top-center { content: ""; } @top-right { content: ${cssString(detail)}; } }`,
    "@page stacked:first { @top-left { content: none; } @top-center { content: none; } @top-right { content: none; } }",
  ].join("\n");
}
