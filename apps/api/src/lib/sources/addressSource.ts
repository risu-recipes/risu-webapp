import type { FoundRecipe, FoundRecipes } from "./foundRecipe";
import type { SourceFetch } from "./sourceFetch";
import { maxSourceRecipes, sourceFileName, sourcePageSchema, sourceRecipeSchema } from "@risu/shared/sourceFormat";
import { foundRecipe, unknownDate } from "./foundRecipe";
import { SourceError } from "./sourceError";
import { webAddress } from "./webAddress";

const maxPages = 100;

/** An address without a path means the file with the usual name there */
export function fileAddressOf(address: string): string {
  const url = new URL(address);
  url.hash = "";
  if (url.pathname === "/" && !url.search) url.pathname = `/${sourceFileName}`;
  return url.href;
}

function toFoundRecipe(name: string, page: string, raw: unknown): FoundRecipe | undefined {
  const { data } = sourceRecipeSchema.safeParse(raw);
  if (!data) return undefined;
  const { author, url, picture, stepPictures, createdAt = unknownDate, updatedAt = createdAt, sources, ...fields } = data;
  const originalUrl = webAddress(url, page);
  const cover = webAddress(picture, page);
  const steps = Object.entries(stepPictures).flatMap(([id, link]) => {
    const address = webAddress(link, page);
    return address ? [[id, address] as const] : [];
  });
  return foundRecipe({
    fields: {
      ...fields,
      ownerName: author || name,
      createdAt,
      updatedAt,
      sources: [...(originalUrl ? [{ name, url: originalUrl }] : []), ...sources.map((source) => ({ ...source, url: webAddress(source.url, page) ?? "" }))],
    },
    pictures: { cover, coverThumb: cover, steps: Object.fromEntries(steps) },
    originalUrl,
  });
}

/** Reads all pages of the list */
export async function readAddress(fetch: SourceFetch, address: string, apiKey?: string): Promise<FoundRecipes> {
  const start = fileAddressOf(address);
  const found = new Map<string, FoundRecipe>();
  const read = new Set<string>();
  let name = "";
  let at: string | null = start;
  while (at && !read.has(at) && read.size < maxPages && found.size < maxSourceRecipes) {
    const url: string = at;
    read.add(url);
    const { data } = sourcePageSchema.safeParse(await fetch.json(url, apiKey));
    if (!data) throw new SourceError("source_unreadable");
    name ||= data.name;
    for (const raw of data.recipes) {
      const recipe = toFoundRecipe(name, url, raw);
      if (recipe && found.size < maxSourceRecipes) found.set(recipe.recipe.id, recipe);
    }
    at = webAddress(data.next, url);
    // The key must not go anywhere else
    if (at && new URL(at).origin !== new URL(start).origin) throw new SourceError("source_unreadable");
  }
  return { name, recipes: [...found.values()] };
}
