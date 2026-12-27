import type { RecipeSource } from "@/models/recipe";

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

export function getSourceLabel(source: RecipeSource): string {
  return source.name || parseHttpUrl(source.url)?.hostname || source.url;
}
