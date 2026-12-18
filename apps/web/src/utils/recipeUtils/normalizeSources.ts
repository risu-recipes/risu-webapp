import type { RecipeSource } from "../../models/recipe";

/** Coerces unknown input into a clean list of sources, dropping invalid entries. */
export function normalizeSources(value: unknown): RecipeSource[] {
  if (!Array.isArray(value)) return [];

  return value.flatMap((entry): RecipeSource[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const { name, url } = entry as Record<string, unknown>;
    const source = {
      name: typeof name === "string" ? name.trim() : "",
      url: typeof url === "string" ? url.trim() : "",
    };
    return source.name || source.url ? [source] : [];
  });
}

/** Returns the parsed URL only for http(s) links, so `javascript:` and friends stay plain text. */
export function parseHttpUrl(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed : null;
  } catch {
    return null;
  }
}

/** Text shown for a source: its name, else the host of a link or the raw text. */
export function getSourceLabel(source: RecipeSource): string {
  return source.name || parseHttpUrl(source.url)?.hostname || source.url;
}
