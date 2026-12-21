import type { ImportFile } from "../importFile";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { importFormats } from "@risu/shared/import";
import { describe, expect, it } from "bun:test";
import { testLimits, zipOf } from "../../../test/zips";
import { openImportFile } from "../importFile";
import { importFormatModules } from "./formats";

const step = { steps: [{ text: "Cook" }] };

/** One small file of every format, and what it must be recognized as */
async function samples(): Promise<[string, Uint8Array | string, string][]> {
  const exportJson = { formatVersion: 2, exportedAt: "2026-12-01T00:00:00.000Z", recipes: [] };
  return [
    ["risu-export.zip", await zipOf({ "export.json": exportJson }), "risu-export"],
    ["recipes-export.json", JSON.stringify({ ...exportJson, formatVersion: 1 }), "risu-export-v1"],
    ["recipe.json", JSON.stringify({ title: "A", stepCategories: [step] }), "risu-recipes"],
    ["recipe.json", JSON.stringify({ "@context": "https://schema.org", "@type": "Recipe", "name": "A", "recipeInstructions": "Cook" }), "schema-org"],
    ["page.html", "<!doctype html><html><script type=\"application/ld+json\">{\"@type\":\"Recipe\",\"name\":\"A\",\"recipeIngredient\":[\"1 egg\"]}</script></html>", "schema-org"],
    ["cookbook.zip", await zipOf({ "Recipes/A/recipe.json": { name: "A", recipeIngredient: [], recipeInstructions: ["Cook"] } }), "nextcloud"],
    ["a.zip", await zipOf({ "a.json": { name: "A", slug: "a", recipe_ingredient: [], recipe_instructions: [] } }), "mealie"],
    ["backup.zip", await zipOf({ "database.json": { recipes: [], recipes_ingredients: [] } }), "mealie"],
    ["export.zip", await zipOf({ "1.zip": await zipOf({ "recipe.json": { name: "A", steps: [] } }) }), "tandoor"],
    ["r.paprikarecipes", await zipOf({ "A.paprikarecipe": new Uint8Array(gzipSync(JSON.stringify({ name: "A" }))) }), "paprika"],
    ["A.paprikarecipe", new Uint8Array(gzipSync(JSON.stringify({ name: "A" }))), "paprika"],
  ];
}

async function withFile<T>(name: string, bytes: Uint8Array | string, use: (file: ImportFile) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "risu-detect-"));
  writeFileSync(join(dir, "upload"), bytes);
  const file = await openImportFile(join(dir, "upload"), name, testLimits());
  try {
    return await use(file);
  } finally {
    file.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("import formats", () => {
  it("are registered once each, in the list the shared code knows", () => {
    expect(importFormatModules.map((module) => module.id)).toEqual([...importFormats]);
  });

  it("each recognize their own files and no other format's", async () => {
    for (const [name, bytes, expected] of await samples()) {
      const matches = await withFile(name, bytes, async (file) => {
        const found: string[] = [];
        for (const module of importFormatModules) {
          if (await module.detect(file)) {
            found.push(module.id);
          }
        }
        return found;
      });
      expect({ name, matches }).toEqual({ name, matches: [expected] });
    }
  });

  it("recognize nothing in files of other kinds", async () => {
    const others: [string, Uint8Array | string][] = [
      ["notes.txt", "Just text"],
      ["empty.json", "{}"],
      ["list.json", "[1, 2, 3]"],
      ["broken.json", "{\"title\": "],
      ["photo.jpg", new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3])],
      ["other.zip", await zipOf({ "readme.md": "# Hi" })],
      ["page.html", "<html><body>No recipe</body></html>"],
      ["fake.paprikarecipe", "not gzip"],
    ];
    for (const [name, bytes] of others) {
      const matches = await withFile(name, bytes, async (file) => {
        const found: string[] = [];
        for (const module of importFormatModules) {
          if (await module.detect(file)) {
            found.push(module.id);
          }
        }
        return found;
      });
      expect({ name, matches }).toEqual({ name, matches: [] });
    }
  });
});
