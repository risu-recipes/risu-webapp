import type { DraftIngredient, DraftStep } from "../recipeDraft";
import { findDurations } from "@risu/shared/duration";
import { parseIsoDuration } from "../../recipes/import/durations";
import { parseIngredient } from "../../recipes/import/ingredients";

/** Recognizes a heading line and returns its text, or null for an ordinary line */
export type HeadingOf = (line: string) => string | null;

const noHeadings: HeadingOf = () => null;

/** Lines of free text ("200 g flour, sifted") in groups under their headings, through the URL import's ingredient parser */
export function ingredientGroups(lines: string[], headingOf: HeadingOf = noHeadings): { name: string; ingredients: DraftIngredient[] }[] {
  const groups: { name: string; ingredients: DraftIngredient[] }[] = [{ name: "", ingredients: [] }];
  for (const raw of lines) {
    const line = raw.trim();
    if (line === "") {
      continue;
    }
    const heading = headingOf(line);
    if (heading !== null) {
      groups.push({ name: heading, ingredients: [] });
      continue;
    }
    const parsed = parseIngredient(line);
    groups.at(-1)!.ingredients.push({ name: parsed.name, amount: parsed.amount, unit: parsed.unit, info: parsed.info });
  }
  return groups.filter((group) => group.ingredients.length > 0);
}

/** Step texts in groups under their headings */
export function stepGroups(texts: string[], headingOf: HeadingOf = noHeadings): { name: string; steps: DraftStep[] }[] {
  const groups: { name: string; steps: DraftStep[] }[] = [{ name: "", steps: [] }];
  for (const raw of texts) {
    const text = raw.trim();
    if (text === "") {
      continue;
    }
    const heading = headingOf(text);
    if (heading !== null) {
      groups.push({ name: heading, steps: [] });
    } else {
      groups.at(-1)!.steps.push({ text });
    }
  }
  return groups.filter((group) => group.steps.length > 0);
}

/** "## Sauce" (Nextcloud Cookbook, Markdown) */
export const markdownHeading: HeadingOf = (line) => /^#{1,6}\s+(\S.*)$/.exec(line)?.[1]?.trim() ?? null;

/**
 * A time written by a person or another app: an ISO 8601 duration ("PT1H30M"), "1:30" (hours and minutes), or words
 * in English or German ("1 hr 20 min", "20 Minuten"). Seconds; 0 when nothing is found.
 */
export function freeTextSeconds(value: unknown): number {
  if (typeof value !== "string" || value.trim() === "") {
    return 0;
  }
  const text = value.trim();
  const iso = parseIsoDuration(text);
  if (iso !== undefined) {
    return iso;
  }
  const clock = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (clock) {
    return Number(clock[1]) * 3600 + Number(clock[2]) * 60;
  }
  if (/^\d+(?:[.,]\d+)?$/.test(text)) {
    return Math.round(Number(text.replace(",", ".")) * 60);
  }
  return findDurations(text)[0]?.seconds ?? 0;
}

/** A name for an entry or a folder of a zip, without the folders before it */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

export function folderOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/") + 1);
}

/** Files a Mac adds when it zips a folder, and hidden files */
export function isJunkEntry(path: string): boolean {
  return path.startsWith("__MACOSX/") || path.split("/").some((segment) => segment.startsWith("."));
}
