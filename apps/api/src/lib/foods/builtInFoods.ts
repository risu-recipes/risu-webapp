import type { FoodsFile, UsdaFile } from "@risu/shared/foods/foodData";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { foodsFileSchema, usdaFileSchema } from "@risu/shared/foods/foodData";

/*
 * The built-in food list and the USDA reference list ship as files next to the code (in the Docker image too), like
 * the translations: no import step and nothing to download. They are read on first use and kept in memory.
 */
const foodsUrl = new URL("./data/foods.json", import.meta.url);
const usdaUrl = new URL("./data/usda.json", import.meta.url);

export interface BuiltInFoods extends FoodsFile {
  /** Changes with the file's content, so recipes are matched again after an update brings a new list */
  hash: string;
}

let builtIn: BuiltInFoods | undefined;
let usda: UsdaFile | undefined;

export function readFoodsFile(text: string): BuiltInFoods {
  return { ...foodsFileSchema.parse(JSON.parse(text)), hash: createHash("sha256").update(text).digest("hex").slice(0, 16) };
}

export function builtInFoods(): BuiltInFoods {
  builtIn ??= readFoodsFile(readFileSync(foodsUrl, "utf8"));
  return builtIn;
}

/** Only the admin page's USDA search reads it */
export function usdaFoods(): UsdaFile {
  usda ??= usdaFileSchema.parse(JSON.parse(readFileSync(usdaUrl, "utf8")));
  return usda;
}
