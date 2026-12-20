import type { FetchOnce } from "./guardedFetch";
import type { RecipeImporterDeps } from "./RecipeImporter";
import { Buffer } from "node:buffer";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { recipeInputSchema } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { RecipeImporter } from "./RecipeImporter";

const fixture = (name: string) => readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");
const html = (body: string, headers: Record<string, string> = {}) => () => new Response(body, { headers: { "content-type": "text/html; charset=utf-8", ...headers } });
const categories = [
  { id: "c-breakfast", name: "breakfast" },
  { id: "c-dinner", name: "Dinner" },
];

type Handler = (url: string) => Response | Promise<Response>;

function importerFor(pages: Record<string, Handler>, overrides: Partial<RecipeImporterDeps> = {}) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fetchOnce: FetchOnce = async (url, init) => {
    calls.push({ url, headers: init.headers });
    const handler = pages[url];
    if (!handler) {
      return new Response("missing", { status: 404 });
    }
    return handler(url);
  };
  const importer = new RecipeImporter({
    fetchOnce,
    lookup: async (host) => (host === "internal.test" ? ["10.0.0.5"] : ["93.184.216.34"]),
    categories: () => categories,
    policy: { allowPrivate: false },
    userAgent: "Risu/test (recipe import)",
    ...overrides,
  });
  return { importer, calls };
}

const page = "https://example.test/recipe";

describe("RecipeImporter: reading recipes", () => {
  it("reads a Yoast style graph with a WPRM recipe", async () => {
    const { importer, calls } = importerFor({
      [page]: html(fixture("yoast-wprm.html")),
      "https://example.test/img/pancakes.jpg": () => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } }),
    });
    const { recipe, picture } = await importer.import(page);
    expect(recipe.title).toBe("Best Pancakes");
    expect(recipe.description).toBe("Fluffy pancakes & a crisp edge.");
    expect(recipe.language).toBe("en");
    expect(recipe.prepTime).toBe(600);
    expect(recipe.cookingTime).toBe(900);
    expect(recipe.amountsTo).toEqual({ amount: 4, unit: "servings" });
    expect(recipe.categoryIds).toEqual(["c-breakfast"]);
    expect(recipe.ingredientCategories).toEqual([
      {
        name: "",
        ingredients: [
          { id: "ing-1", name: "all-purpose flour", amount: 1.5, unit: "cup" },
          { id: "ing-2", name: "sugar", amount: 2, unit: "tbsp" },
          { id: "ing-3", name: "egg", amount: 1, unit: "" },
          { id: "ing-4", name: "milk", amount: 1.5, unit: "cup" },
          { id: "ing-5", name: "Pinch of salt", amount: 0, unit: "" },
        ],
      },
    ]);
    expect(recipe.stepCategories).toEqual([
      {
        name: "",
        steps: [
          { id: "step-1", text: "Mix the dry ingredients.", ingredientRefs: [] },
          { id: "step-2", text: "Whisk in egg & milk.", ingredientRefs: [] },
          { id: "step-3", text: "Fry in butter until golden.", ingredientRefs: [] },
        ],
      },
    ]);
    expect(recipe.sources).toEqual([{ name: "Kitchen & Co", url: page }]);
    expect(picture).toEqual({ contentType: "image/jpeg", bytes: new Uint8Array([1, 2, 3]) });
    expect(calls[0]!.headers["user-agent"]).toBe("Risu/test (recipe import)");
    // What comes back can be saved as it is (the import format writes "no rating" as 0)
    expect(recipeInputSchema.safeParse({ language: "en", ...recipe, rating: null }).success).toBe(true);
  });

  it("reads a plain recipe: string instructions, a serves text, German units, a relative image", async () => {
    const { importer, calls } = importerFor({ [page]: html(fixture("plain.html")), "https://example.test/bilder/gulasch.jpg": () => new Response("x", { status: 404 }) });
    const { recipe, picture } = await importer.import(page);
    expect(recipe.language).toBe("de");
    expect(recipe.amountsTo).toEqual({ amount: 6, unit: "servings" });
    expect(recipe.prepTime).toBe(1800);
    expect(recipe.cookingTime).toBe(7200);
    expect(recipe.ingredientCategories[0]!.ingredients.map(({ name, amount, unit }) => ({ name, amount, unit }))).toEqual([
      { name: "Rindfleisch", amount: 500, unit: "g" },
      { name: "Zwiebeln", amount: 2, unit: "" },
      { name: "Paprikapulver", amount: 1, unit: "tbsp" },
      { name: "K\u00FCmmel", amount: 0.5, unit: "tsp" },
      { name: "Knoblauchzehen", amount: 3, unit: "" },
      { name: "Salz nach Geschmack", amount: 0, unit: "" },
    ]);
    expect(recipe.stepCategories[0]!.steps.map((step) => step.text)).toEqual(["Fleisch anbraten.", "Zwiebeln dazugeben.", "Zwei Stunden schmoren."]);
    expect(recipe.sources).toEqual([{ name: "example.test", url: page }]);
    // A picture that cannot be had does not fail the import
    expect(picture).toBeUndefined();
    expect(calls.map((call) => call.url)).toContain("https://example.test/bilder/gulasch.jpg");
  });

  it("groups steps by HowToSection, reads @type arrays and an ImageObject, and a numeric yield", async () => {
    const { importer } = importerFor({
      [page]: html(fixture("sections.html")),
      "https://example.test/cake.png": () => new Response(new Uint8Array([9]), { headers: { "content-type": "image/png" } }),
    });
    const { recipe, picture } = await importer.import(page);
    expect(recipe.title).toBe("Layer Cake");
    expect(recipe.amountsTo).toEqual({ amount: 12, unit: "servings" });
    expect(recipe.stepCategories.map((group) => [group.name, group.steps.map((step) => step.text)])).toEqual([
      ["Cake", ["Bake the layers.", "Let them cool."]],
      ["Frosting", ["Whip the butter."]],
    ]);
    expect(new Set(recipe.stepCategories.flatMap((group) => group.steps.map((step) => step.id))).size).toBe(3);
    expect(picture?.contentType).toBe("image/png");
  });

  it("finds a recipe under mainEntity", async () => {
    const { importer } = importerFor({ [page]: html(fixture("nested.html")) });
    const { recipe } = await importer.import(page, { withPicture: false });
    expect(recipe.title).toBe("Nested Soup");
    expect(recipe.language).toBe("en");
  });

  it("skips a block with broken JSON and uses the valid one", async () => {
    const { importer } = importerFor({ [page]: html(fixture("broken-then-valid.html")) });
    const { recipe } = await importer.import(page);
    expect(recipe.title).toBe("Fine Omelette");
    expect(recipe.stepCategories[0]!.steps).toHaveLength(2);
  });

  it("says no_recipe_found for a page without a recipe or without any JSON-LD", async () => {
    const { importer } = importerFor({ [page]: html(fixture("no-recipe.html")), "https://example.test/bare": html("<html><body>hi</body></html>") });
    await expect(importer.import(page)).rejects.toMatchObject({ code: "no_recipe_found" });
    await expect(importer.import("https://example.test/bare")).rejects.toMatchObject({ code: "no_recipe_found" });
  });

  it("says no_recipe_found for a recipe without ingredients and steps", async () => {
    const body = "<script type=\"application/ld+json\">{\"@type\":\"Recipe\",\"name\":\"Empty\"}</script>";
    const { importer } = importerFor({ [page]: html(body) });
    await expect(importer.import(page)).rejects.toMatchObject({ code: "no_recipe_found" });
  });

  it("does not fetch the picture when asked not to", async () => {
    const { importer, calls } = importerFor({ [page]: html(fixture("sections.html")) });
    const { picture } = await importer.import(page, { withPicture: false });
    expect(picture).toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it("decodes a page in another charset", async () => {
    const latin = Buffer.from(fixture("plain.html"), "latin1");
    const { importer } = importerFor({ [page]: () => new Response(latin, { headers: { "content-type": "text/html; charset=iso-8859-1" } }) });
    const { recipe } = await importer.import(page, { withPicture: false });
    expect(recipe.ingredientCategories[0]!.ingredients[3]!.name).toBe("K\u00FCmmel");
  });

  it("reads the site name from a WebSite node when the page has no og:site_name", async () => {
    const body = fixture("yoast-wprm.html").replace(/<meta property="og:site_name"[^>]*>/, "");
    const { importer } = importerFor({ [page]: html(body) });
    expect((await importer.import(page, { withPicture: false })).recipe.sources[0]!.name).toBe("Kitchen Co Blog");
  });
});

describe("RecipeImporter: guarding the fetch", () => {
  const recipePage = html(fixture("nested.html"));

  it.each([
    ["not a link", "invalid_url"],
    ["ftp://example.test/x", "invalid_url"],
    ["file:///etc/passwd", "invalid_url"],
    ["javascript:alert(1)", "invalid_url"],
    ["http://127.0.0.1/", "blocked_target"],
    ["http://localhost/", "blocked_target"],
    ["http://10.1.2.3/", "blocked_target"],
    ["http://192.168.1.1/", "blocked_target"],
    ["http://169.254.169.254/latest/meta-data/", "blocked_target"],
    ["http://[::1]/", "blocked_target"],
    ["http://[fe80::1]/", "blocked_target"],
    ["http://[::ffff:7f00:1]/", "blocked_target"],
    ["http://internal.test/", "blocked_target"],
  ])("refuses %s as %s without fetching", async (link, code) => {
    const { importer, calls } = importerFor({}, { lookup: async (host) => (host === "localhost" ? ["127.0.0.1"] : host === "internal.test" ? ["10.0.0.5"] : ["93.184.216.34"]) });
    await expect(importer.import(link)).rejects.toMatchObject({ code });
    expect(calls).toEqual([]);
  });

  it("allows local addresses only with the switch, and metadata addresses never", async () => {
    const { importer } = importerFor({ "http://10.0.0.5/recipe": recipePage }, { policy: { allowPrivate: true } });
    expect((await importer.import("http://10.0.0.5/recipe", { withPicture: false })).recipe.title).toBe("Nested Soup");
    await expect(importer.import("http://169.254.169.254/")).rejects.toMatchObject({ code: "blocked_target" });
  });

  it("allows plain http to a public address", async () => {
    const { importer } = importerFor({ "http://example.test/recipe": recipePage });
    expect((await importer.import("http://example.test/recipe", { withPicture: false })).recipe.title).toBe("Nested Soup");
  });

  it("follows redirects and records the final address as the source", async () => {
    const { importer } = importerFor({
      "https://short.test/r": () => new Response(null, { status: 301, headers: { location: "https://example.test/recipe" } }),
      [page]: recipePage,
    });
    const { recipe } = await importer.import("https://short.test/r", { withPicture: false });
    expect(recipe.sources[0]!.url).toBe(page);
  });

  it("refuses a redirect to a private or metadata address and checks every hop", async () => {
    for (const target of ["http://127.0.0.1:8080/admin", "http://169.254.169.254/latest", "http://internal.test/x"]) {
      const { importer, calls } = importerFor({ "https://example.test/go": () => new Response(null, { status: 302, headers: { location: target } }) });
      await expect(importer.import("https://example.test/go")).rejects.toMatchObject({ code: "blocked_target" });
      expect(calls.map((call) => call.url)).toEqual(["https://example.test/go"]);
    }
  });

  it("stops after too many redirects", async () => {
    const { importer, calls } = importerFor({ "https://example.test/loop": () => new Response(null, { status: 302, headers: { location: "https://example.test/loop" } }) });
    await expect(importer.import("https://example.test/loop")).rejects.toMatchObject({ code: "unreachable" });
    expect(calls).toHaveLength(5);
  });

  it.each([
    [401, {}, "site_refused"],
    [403, {}, "site_refused"],
    [429, {}, "site_refused"],
    [451, {}, "site_refused"],
    [503, { "cf-mitigated": "challenge" }, "site_refused"],
    [404, {}, "page_not_found"],
    [410, {}, "page_not_found"],
    [500, {}, "site_error"],
    [503, {}, "site_error"],
    [400, {}, "unreachable"],
    [304, {}, "unreachable"],
  ])("tells what an HTTP %d answer means", async (status, headers, code) => {
    const { importer } = importerFor({ "https://example.test/page": () => new Response(status === 304 ? null : "no", { status, headers }) });
    await expect(importer.import("https://example.test/page")).rejects.toMatchObject({ code, status: 422 });
  });

  it("is site_not_found for a name that does not resolve and unreachable for a failing connection", async () => {
    const { importer } = importerFor({ "https://example.test/boom": () => Promise.reject(new Error("ECONNRESET")) });
    await expect(importer.import("https://example.test/boom")).rejects.toMatchObject({ code: "unreachable" });
    const none = importerFor({}, { lookup: async () => Promise.reject(new Error("ENOTFOUND")) }).importer;
    await expect(none.import("https://nowhere.test/")).rejects.toMatchObject({ code: "site_not_found" });
  });

  it("refuses content that is not HTML", async () => {
    const { importer } = importerFor({
      "https://example.test/pdf": () => new Response("%PDF", { headers: { "content-type": "application/pdf" } }),
      "https://example.test/none": () => new Response("<html></html>"),
    });
    await expect(importer.import("https://example.test/pdf")).rejects.toMatchObject({ code: "not_a_web_page" });
    await expect(importer.import("https://example.test/none")).rejects.toMatchObject({ code: "not_a_web_page" });
  });

  it("refuses a page over the size limit, by its header and by counting what arrives", async () => {
    const big = new Uint8Array(2000).fill(32);
    const { importer } = importerFor(
      {
        "https://example.test/declared": () => new Response("x", { headers: { "content-type": "text/html", "content-length": "5000" } }),
        "https://example.test/streamed": () => new Response(big, { headers: { "content-type": "text/html" } }),
      },
      { limits: { maxPageBytes: 1000 } }
    );
    await expect(importer.import("https://example.test/declared")).rejects.toMatchObject({ code: "page_too_large" });
    await expect(importer.import("https://example.test/streamed")).rejects.toMatchObject({ code: "page_too_large" });
  });

  it("times out a page that does not answer", async () => {
    const { importer } = importerFor({ "https://example.test/slow": () => new Promise<Response>(() => {}) }, { limits: { timeoutMs: 30 } });
    await expect(importer.import("https://example.test/slow")).rejects.toMatchObject({ code: "site_timeout" });
  });

  it("drops a picture that is too large, not an image, or an SVG, and still returns the recipe", async () => {
    const body = fixture("sections.html");
    const answers: Response[] = [
      new Response(new Uint8Array(2000), { headers: { "content-type": "image/png" } }),
      new Response("<html></html>", { headers: { "content-type": "text/html" } }),
      new Response("<svg/>", { headers: { "content-type": "image/svg+xml" } }),
    ];
    for (const answer of answers) {
      const { importer } = importerFor({ [page]: html(body), "https://example.test/cake.png": () => answer }, { limits: { maxImageBytes: 1000 } });
      const result = await importer.import(page);
      expect(result.recipe.title).toBe("Layer Cake");
      expect(result.picture).toBeUndefined();
    }
  });

  it("does not follow a picture that redirects inward", async () => {
    const { importer } = importerFor({
      [page]: html(fixture("sections.html")),
      "https://example.test/cake.png": () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/x.png" } }),
    });
    expect((await importer.import(page)).picture).toBeUndefined();
  });
});
