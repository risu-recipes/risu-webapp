import { describe, expect, it } from "vitest";
import { peerOriginSchema, peerRecipeEntrySchema } from "./peer";

describe("the address of a server", () => {
  it.each(["https://recipes.example.org", "https://recipes.example.org:8443", "http://192.168.1.4:3000"])("takes %s", (origin) => {
    expect(peerOriginSchema.safeParse(origin).success).toBe(true);
  });

  it.each(["https://recipes.example.org/", "https://recipes.example.org/risu", "https://a:b@recipes.example.org", "https://recipes.example.org?x=1", "ftp://recipes.example.org", "HTTPS://Recipes.example.org", "nonsense"])("refuses %s", (origin) => {
    expect(peerOriginSchema.safeParse(origin).success).toBe(false);
  });
});

describe("a recipe in the list of another server", () => {
  const entry = {
    id: "r1",
    version: "1",
    title: "Pho",
    description: "",
    language: "en",
    difficulty: 2,
    prepTime: 600,
    cookingTime: 6600,
    ownerName: "Tom",
    categories: ["Dinner"],
    ingredients: ["Star anise"],
    stars: { average: 4.7, count: 9 },
    hasCover: true,
    coverPosition: { x: 50, y: 50 },
    imageVersion: 1,
    createdAt: "2026-12-01T10:00:00.000Z",
    copyOf: null,
  };

  it("drops what a newer server adds, also inside", () => {
    const newer = { ...entry, colour: "red", coverPosition: { ...entry.coverPosition, zoom: 2 } };
    expect(peerRecipeEntrySchema.parse(newer)).toEqual(entry);
  });

  it("refuses an id that could change the path it is put into", () => {
    expect(peerRecipeEntrySchema.safeParse({ ...entry, id: "../admin" }).success).toBe(false);
  });
});
