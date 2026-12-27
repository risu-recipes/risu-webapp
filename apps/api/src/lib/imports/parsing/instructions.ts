import type { JsonObject } from "../../json";
import { recipeLimits } from "@risu/shared/recipe";
import { isObject } from "../../json";
import { follow } from "./jsonLd";
import { oneLine, plainText } from "./text";

export interface StepGroup {
  name: string;
  steps: string[];
}

const maxDepth = 6;
/** Caps work on text that never becomes a step */
const maxVisited = 5000;
const maxCharacters = 1_000_000;

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);

/** Text, lists, or `@id` linked sections; each is read once, so self-references end */
export function readInstructions(value: unknown, byId: Map<string, JsonObject>): StepGroup[] {
  const groups: StepGroup[] = [];
  const seen = new Set<JsonObject>();
  let visited = 0;
  let characters = 0;

  const add = (name: string, text: string) => {
    characters += text.length;
    const steps = plainText(text).split("\n").filter((step) => step !== "");
    const last = groups.at(-1);
    if (last && last.name === name) {
      last.steps.push(...steps.slice(0, recipeLimits.stepsPerGroup - last.steps.length));
    } else if (steps.length > 0 && groups.length < recipeLimits.groups) {
      groups.push({ name, steps: steps.slice(0, recipeLimits.stepsPerGroup) });
    }
  };

  const visitAll = (entries: unknown[], section: string, depth: number): void => {
    for (const entry of entries) {
      if (++visited > maxVisited || characters > maxCharacters) {
        return;
      }
      visit(follow(entry, byId), section, depth);
    }
  };

  const visit = (item: unknown, section: string, depth: number): void => {
    if (typeof item === "string") {
      add(section, item);
      return;
    }
    if (!isObject(item) || seen.has(item)) {
      return;
    }
    seen.add(item);
    const hasText = typeof item.text === "string" && item.text.trim() !== "";
    if (item.itemListElement !== undefined && !hasText) {
      const name = typeof item.name === "string" ? oneLine(item.name) : "";
      if (depth < maxDepth) {
        visitAll(asList(item.itemListElement), name || section, depth + 1);
      }
      return;
    }
    const text = hasText ? item.text : item.name;
    if (typeof text === "string") {
      add(section, text);
    }
  };

  visitAll(asList(follow(value, byId)), "", 0);
  return groups;
}
