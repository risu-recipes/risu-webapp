import type { SourceServiceDeps } from "../lib/sources/service";

/** A meal as TheMealDB sends it */
export const mealOf = (id: string, name: string, changes: Record<string, string | null> = {}) => ({
  idMeal: id,
  strMeal: name,
  strCategory: "Beef",
  strArea: "British",
  strInstructions: "1. Fry the beef.\r\n\r\n2. Serve it.",
  strMealThumb: `https://pictures.example.net/${id}.jpg`,
  strSource: "https://www.cook.example.net/beef",
  strYoutube: "",
  strIngredient1: "Beef",
  strMeasure1: "500g",
  strIngredient2: "Salt",
  strMeasure2: "To taste",
  strIngredient3: "",
  strMeasure3: null,
  dateModified: "2024-05-01 10:00:00",
  ...changes,
});

/** Stands for the internet: answers by address, and keeps what was asked */
export function createSourceNetwork() {
  const requests: { url: string; authorization: string | undefined }[] = [];
  const pages = new Map<string, () => Response>();
  const meals = { key: "goodkey", list: [mealOf("1", "Beef pie"), mealOf("2", "Corned beef")] };

  function theMealDb({ pathname, searchParams }: URL): Response {
    if (pathname !== `/api/json/v1/${meals.key}/search.php`) return new Response("<html>", { status: 404 });
    const found = meals.list.filter(({ strMeal }) => strMeal.toLowerCase().startsWith(searchParams.get("f")!));
    return Response.json({ meals: found.length > 0 ? found : null });
  }

  const deps: SourceServiceDeps = {
    lookup: async (host) => [host.endsWith(".lan") ? "192.168.1.5" : "93.184.216.34"],
    fetch: async (url, { headers, signal }) => {
      signal?.throwIfAborted();
      requests.push({ url, authorization: headers?.authorization });
      const target = new URL(url);
      const page = pages.get(url);
      if (page) return page();
      if (target.host === "www.themealdb.com") return theMealDb(target);
      throw new Error("connection refused");
    },
  };
  return {
    deps,
    requests,
    meals,
    answer: (url: string, page: () => Response) => pages.set(url, page),
    offerList: (url: string, recipes: unknown[], more: Record<string, unknown> = {}) => pages.set(url, () => Response.json({ format: "risu-recipes", version: 1, name: "Risu Kitchen", recipes, ...more })),
  };
}

export type SourceNetwork = ReturnType<typeof createSourceNetwork>;
