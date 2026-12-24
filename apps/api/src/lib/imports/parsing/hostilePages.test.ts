import { describe, expect, it } from "bun:test";
import { metaContentOf, pageLanguageOf } from "./html";
import { jsonLdBlocks } from "./jsonLd";
import { findRecipe } from "./schemaRecipe";
import { oneLine, plainText } from "./text";
import { toRecipeJson, yieldOf } from "./toRecipeJson";

/** The largest page the import reads (see guardedFetch.ts) */
const pageBytes = 3 * 1024 * 1024;
/** Each of these takes milliseconds; read the careless way they took minutes, so a slow machine cannot blur the difference */
const budgetMs = 5000;

function within(work: () => unknown): void {
  const start = performance.now();
  work();
  expect(performance.now() - start).toBeLessThan(budgetMs);
}

const filled = (part: string, length = pageBytes) => part.repeat(Math.ceil(length / part.length));
const page = (graph: unknown[]) => `<html><script type="application/ld+json">${JSON.stringify({ "@graph": graph })}</script></html>`;
const recipe = (extra: object) => ({ "@type": "Recipe", "name": "Soup", "recipeIngredient": ["1 onion"], ...extra });
const read = (graph: unknown[]) => toRecipeJson(findRecipe(page(graph))!, { url: "https://example.test/" }, []);

describe("pages made to keep the server busy", () => {
  it("reads tags that are never closed once", () => {
    within(() => expect(jsonLdBlocks(filled("<script>"))).toEqual([]));
    within(() => expect(jsonLdBlocks(filled("<script "))).toEqual([]));
    within(() => expect(metaContentOf(filled("<meta "), "og:site_name")).toBeUndefined());
    within(() => expect(pageLanguageOf(filled("<html "))).toBeUndefined());
    within(() => plainText(filled("<")));
    within(() => oneLine(filled("</p ")));
  });

  it("reads a yield of nothing but brackets once", () => {
    within(() => expect(yieldOf(`4 ${filled(")")}x`).amount).toBe(4));
  });

  it("comes to an end with sections that list themselves", () => {
    const section = { "@id": "s", "@type": "HowToSection", "itemListElement": [...Array.from({ length: 100 }, () => ({ "@id": "s" })), "Stir"] };
    within(() => {
      expect(read([recipe({ recipeInstructions: [{ "@id": "s" }] }), section]).stepCategories.map((group) => group.steps.map((step) => step.text))).toEqual([["Stir"]]);
    });
  });

  it("comes to an end with levels of sections that each list the next one many times", () => {
    const levels = Array.from({ length: 6 }, (_, level) => ({ "@id": `s${level}`, "@type": "HowToSection", "itemListElement": Array.from({ length: 60 }, () => ({ "@id": `s${level + 1}` })) }));
    within(() => read([recipe({ recipeInstructions: [{ "@id": "s0" }] }), ...levels, { "@id": "s6", "text": "Stir" }]));
  });
});
