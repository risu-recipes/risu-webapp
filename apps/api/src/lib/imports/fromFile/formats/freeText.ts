import type { DraftIngredient, DraftStep } from "../recipeDraft";
import { findDurations } from "@risu/shared/duration";
import { parseIsoDuration } from "../../parsing/durations";
import { parseIngredient } from "../../parsing/ingredients";

/** Heading text, or null */
export type HeadingOf = (line: string) => string | null;

const noHeadings: HeadingOf = () => null;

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

const maxTimeTextLength = 200;

/** ISO 8601, "1:30" or English/German words; returns seconds, 0 if none */
export function freeTextSeconds(value: unknown): number {
  if (typeof value !== "string" || value.trim() === "") {
    return 0;
  }
  // Cut long text, so a file cannot make parsing expensive
  const text = value.trim().slice(0, maxTimeTextLength);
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
