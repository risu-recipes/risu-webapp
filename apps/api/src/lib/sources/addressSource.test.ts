import type { SourceNetwork } from "../../test/sourceHelpers";
import { recipeLimits } from "@risu/shared/recipe";
import { beforeEach, describe, expect, it } from "bun:test";
import { createSourceNetwork } from "../../test/sourceHelpers";
import { fileAddressOf, readAddress } from "./addressSource";
import { createSourceFetch } from "./sourceFetch";

const config = { sources: { allow_insecure_targets: false, timeout_seconds: 5 } } as Parameters<typeof createSourceFetch>[0]["config"];
const file = "https://kitchen.example.org/risu-recipes.json";
const soup = { id: "soup", title: "Soup", language: "de" };

let network: SourceNetwork;
const read = (address = file, apiKey?: string) => readAddress(createSourceFetch({ config }, network.deps), address, apiKey);
const problemOf = (reading: Promise<unknown>) => reading.then(() => null, (error) => error.problem);

beforeEach(() => {
  network = createSourceNetwork();
});

describe("fileAddressOf", () => {
  it("adds the usual file name to an address without a path", () => {
    expect(fileAddressOf("https://kitchen.example.org")).toBe(file);
    expect(fileAddressOf("https://kitchen.example.org/list.json?x=1#top")).toBe("https://kitchen.example.org/list.json?x=1");
  });
});

describe("readAddress", () => {
  it("reads all fields, with addresses relative to the file", async () => {
    network.offerList(file, [{
      ...soup,
      author: "Lena",
      prepTime: 600,
      cookingTime: 1200,
      amountsTo: { amount: 4, unit: "" },
      categories: ["Dinner"],
      ingredientCategories: [{ name: "", ingredients: [{ id: "a", name: "Kartoffel", amount: 2, unit: "" }] }],
      stepCategories: [{ name: "", steps: [{ id: "b", text: "Kochen." }] }],
      url: "/soup",
      picture: "soup.jpg",
      stepPictures: { b: "step.jpg" },
      createdAt: "2025-01-01T00:00:00Z",
    }]);
    const { name, recipes } = await read("https://kitchen.example.org");
    expect(name).toBe("Risu Kitchen");
    expect(recipes[0]).toMatchObject({
      originalUrl: "https://kitchen.example.org/soup",
      pictures: { cover: "https://kitchen.example.org/soup.jpg", coverThumb: "https://kitchen.example.org/soup.jpg", steps: { b: "https://kitchen.example.org/step.jpg" } },
      recipe: { ownerName: "Lena", language: "de", categories: ["Dinner"], amountsTo: { amount: 4 }, stepPictureIds: ["b"], sources: [{ name: "Risu Kitchen", url: "https://kitchen.example.org/soup" }] },
    });
  });

  it("leaves out unreadable recipes and dangerous links", async () => {
    network.offerList(file, [{ id: "bad" }, { ...soup, url: "javascript:alert(1)", sources: [{ name: "x", url: "javascript:alert(1)" }] }]);
    const { recipes } = await read();
    expect(recipes).toHaveLength(1);
    expect(recipes[0]).toMatchObject({ originalUrl: null, recipe: { sources: [{ name: "x", url: "" }] } });
  });

  it("adds its page to the sources of a recipe that has all it may have", async () => {
    const sources = Array.from({ length: recipeLimits.sources }, (_, index) => ({ name: `Book ${index}` }));
    network.offerList(file, [{ ...soup, url: "/soup", sources }]);
    const [found] = (await read()).recipes;
    expect(found!.recipe.sources).toHaveLength(recipeLimits.sources);
    expect(found!.recipe.sources[0]).toEqual({ name: "Risu Kitchen", url: "https://kitchen.example.org/soup" });
  });

  it("leaves out recipes that are too large, also through the addresses of their pictures", async () => {
    const steps = Array.from({ length: 300 }, (_, index) => ({ id: `s${index}`, text: "Stir." }));
    const stepPictures = Object.fromEntries(steps.map(({ id }) => [id, `/${"x".repeat(1500)}.jpg`]));
    network.offerList(file, [soup, { ...soup, id: "pictures", stepCategories: [{ steps }], stepPictures }]);
    expect((await read()).recipes.map(({ entry }) => entry.id)).toEqual(["soup"]);
  });

  it("follows the pages of a list, and stops when they go in circles", async () => {
    network.offerList(file, [soup], { next: "?page=2" });
    network.offerList(`${file}?page=2`, [{ ...soup, id: "pie" }], { next: "?page=2" });
    expect((await read()).recipes.map(({ entry }) => entry.id)).toEqual(["soup", "pie"]);
    expect(network.requests).toHaveLength(2);
  });

  it("sends the key along, but never to another origin", async () => {
    network.offerList(file, [soup]);
    await read(file, "secret");
    expect(network.requests).toEqual([{ url: file, authorization: "Bearer secret" }]);
    network.offerList(file, [soup], { next: "https://other.example.org/list.json" });
    expect(await problemOf(read(file, "secret"))).toBe("source_unreadable");
    network.answer(file, () => new Response(null, { status: 302, headers: { location: "https://other.example.org/list.json" } }));
    network.offerList("https://other.example.org/list.json", [soup]);
    await read(file, "secret");
    expect(network.requests.at(-1)).toEqual({ url: "https://other.example.org/list.json", authorization: undefined });
  });

  it("never asks addresses in the own network, also not after a redirect", async () => {
    network.offerList("https://nas.lan/risu-recipes.json", [soup]);
    expect(await problemOf(read("https://nas.lan"))).toBe("source_unreachable");
    expect(await problemOf(read("http://kitchen.example.org"))).toBe("source_unreachable");
    expect(network.requests).toEqual([]);
    network.answer(file, () => new Response(null, { status: 302, headers: { location: "https://nas.lan/risu-recipes.json" } }));
    expect(await problemOf(read())).toBe("source_unreachable");
    expect(network.requests.map(({ url }) => url)).toEqual([file]);
  });

  it("says what is wrong", async () => {
    expect(await problemOf(read())).toBe("source_unreachable");
    network.answer(file, () => new Response("<html>"));
    expect(await problemOf(read())).toBe("source_unreadable");
    network.answer(file, () => Response.json({ recipes: [] }));
    expect(await problemOf(read())).toBe("source_unreadable");
    network.answer(file, () => new Response("", { status: 401 }));
    expect(await problemOf(read())).toBe("source_key_refused");
    network.answer(file, () => new Response("", { status: 500 }));
    expect(await problemOf(read())).toBe("source_unreachable");
    network.answer(file, () => new Response(null, { status: 302, headers: { location: file } }));
    expect(await problemOf(read())).toBe("source_unreachable");
  });
});
