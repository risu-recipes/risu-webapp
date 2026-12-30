import type { UnmatchedFoodName, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import type { FoodLanguageCode } from "@risu/shared/foods/foodLanguage";
import type { DbCtx } from "../../context";
import type { RecipeRow } from "../../db/schema";
import type { Catalog } from "./catalog";
import { unlinkedIngredientsOf } from "@risu/shared/foods/linkRules";
import { nameWords } from "@risu/shared/foods/normalize";
import { foodLanguageOf, foodNamedInside, foodNameIn, searchFoods } from "@risu/shared/foods/search";
import { asc, eq } from "drizzle-orm";
import { ignoredFoodNames } from "../../db/schema";
import { shownSourceRecipes, sourceRecipesOf } from "../sources/sources";
import { getCatalog } from "./catalog";
import { recipesInBatches } from "./recipeBatches";

/** Names from private recipes show only from this many users, to reveal nothing about one */
export const privateNameMinPeople = 3;

/** What unmatched names are grouped and ignored by: folded, without amounts or what follows a comma */
export const unmatchedKeyOf = (name: string) => nameWords(name).join(" ");

interface SpellingTally {
  recipes: number;
  people: Set<string>;
  public: boolean;
}

interface Tally extends SpellingTally {
  key: string;
  spellings: Map<string, SpellingTally>;
  languages: Map<FoodLanguageCode, number>;
}

const count = (tally: SpellingTally, recipe: { ownerId: string; visibility: string }) => {
  tally.recipes += 1;
  tally.people.add(recipe.ownerId);
  tally.public ||= recipe.visibility === "public";
};

const mayShow = (tally: Pick<Tally, "public" | "people">) => tally.public || tally.people.size >= privateNameMinPeople;

/** The most common one; of equally common ones the shortest ("Gochujang" before "Gochujang, mild") */
const mostCommon = <T extends string>(counts: Map<T, number>): T => [...counts].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0]))[0][0];

/** Best search hit, else the longest food name inside it */
function suggestionFor(catalog: Catalog, name: string, language: FoodLanguageCode): UnmatchedFoodName["suggestion"] {
  const food = searchFoods(catalog.foods, name, { language, limit: 1 })[0]?.food ?? foodNamedInside(catalog.foods, name);
  return food ? { id: food.id, name: foodNameIn(food, language) } : null;
}

type TalliedRecipe = Pick<RecipeRow, "ownerId" | "visibility" | "language" | "ingredientCategories">;

/** Includes the ignored names */
function tallyUnmatched(ctx: DbCtx): { tallies: Tally[]; ignored: { label: string }[] } {
  const { db } = ctx;
  const catalog = getCatalog(ctx);
  const ignored = db.select().from(ignoredFoodNames).orderBy(asc(ignoredFoodNames.label)).all();
  const ignoredKeys = new Set(ignored.map((row) => row.name));
  const tallies = new Map<string, Tally>();
  const tallyAll = (batch: TalliedRecipe[]) => {
    for (const recipe of batch) {
      const seen = new Set<string>();
      for (const ingredient of unlinkedIngredientsOf(catalog, recipe)) {
        const name = ingredient.name.trim();
        const key = unmatchedKeyOf(name);
        if (!key || seen.has(key) || ignoredKeys.has(key)) continue;
        seen.add(key);
        const tally = tallies.get(key) ?? { key, recipes: 0, people: new Set(), public: false, spellings: new Map(), languages: new Map() };
        count(tally, recipe);
        const spelling = tally.spellings.get(name) ?? { recipes: 0, people: new Set(), public: false };
        count(spelling, recipe);
        tally.spellings.set(name, spelling);
        const language = foodLanguageOf(recipe.language);
        tally.languages.set(language, (tally.languages.get(language) ?? 0) + 1);
        tallies.set(key, tally);
      }
    }
  };
  for (const batch of recipesInBatches(db)) tallyAll(batch);
  // Everyone signed in can see these
  tallyAll(shownSourceRecipes(ctx).map((recipe) => ({ ...recipe, ownerId: recipe.key, visibility: "public" })));
  return { tallies: [...tallies.values()].filter(mayShow), ignored };
}

/** Only spellings that may be shown, never one person's private one; else the shared words */
function shownName(tally: Tally): string {
  const shown = new Map([...tally.spellings].filter(([, spelling]) => mayShow(spelling)).map(([name, spelling]) => [name, spelling.recipes]));
  return shown.size > 0 ? mostCommon(shown) : tally.key;
}

/** Never says which recipes. Private names need `privateNameMinPeople` users; "No food" and ignored are left out */
export function unmatchedFoodNames(ctx: DbCtx, { limit }: { limit?: number } = {}): UnmatchedFoodNames & { total: number } {
  const catalog = getCatalog(ctx);
  const { tallies, ignored } = tallyUnmatched(ctx);
  const sorted = tallies.map((tally) => ({ name: shownName(tally), recipes: tally.recipes, language: mostCommon(tally.languages) })).sort((a, b) => b.recipes - a.recipes || a.name.localeCompare(b.name));
  // A suggestion is a search through every food, so only the names returned get one
  const items = sorted.slice(0, limit).map((item) => ({ ...item, suggestion: suggestionFor(catalog, item.name, item.language) }));
  return { items, ignored: ignored.map((row) => row.label), total: sorted.length };
}

/** Count without the costly suggestions */
export function unmatchedFoodNameCount(ctx: DbCtx): number {
  return tallyUnmatched(ctx).tallies.length;
}

/** Different names in the recipes of one source, without the ignored ones */
export function unmatchedNamesIn(ctx: DbCtx, sourceKey: string): number {
  const catalog = getCatalog(ctx);
  const ignored = new Set(ctx.db.select({ name: ignoredFoodNames.name }).from(ignoredFoodNames).all().map((row) => row.name));
  const names = sourceRecipesOf(ctx, sourceKey).flatMap((recipe) => unlinkedIngredientsOf(catalog, recipe).map(({ name }) => unmatchedKeyOf(name)));
  return new Set(names.filter((name) => name && !ignored.has(name))).size;
}

export function ignoreFoodName(ctx: DbCtx, actorId: string, name: string): void {
  const key = unmatchedKeyOf(name);
  if (!key) return;
  ctx.db.insert(ignoredFoodNames).values({ name: key, label: name.trim(), createdBy: actorId }).onConflictDoNothing().run();
}

export function unignoreFoodName(ctx: DbCtx, name: string): void {
  ctx.db.delete(ignoredFoodNames).where(eq(ignoredFoodNames.name, unmatchedKeyOf(name))).run();
}
