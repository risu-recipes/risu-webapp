import type { ParentOf } from "@risu/shared/foods/pantry";
import { maxSharedFoods } from "@risu/shared/cook";
import { coveredBy, lineOf, sameFamily } from "@risu/shared/foods/pantry";

/** What two recipes are compared by */
export interface ComparedRecipe {
  id: string;
  title: string;
  /** The counted foods, staples left out, each once */
  foods: readonly string[];
  categoryIds: readonly string[];
  /** Seconds; 0 when it is not filled in */
  totalTime: number;
}

export interface SimilarRecipe {
  id: string;
  /** 0 to 1, a little more when it is like several of the picked recipes */
  score: number;
  /** Its foods that the picked recipe it is most like uses too, rarest first, at most `maxSharedFoods`; of a food and its kind only one */
  shares: string[];
}

/** What each part adds at most; together 1 */
const foodPart = 0.7;
const categoryPart = 0.25;
const timePart = 0.05;

/**
 * What a recipe must reach to be listed. Foods alone get there with a good third of their weight in common; a rare
 * category (soup) gets there with a similar time; a common one (dinner), the same time and an onion do not.
 */
export const similarThreshold = 0.25;

/** What being like the other picked recipes as well adds, per recipe and at most */
const severalPart = 0.1;

/** As if so many more recipes used none of the foods, so a food that all of a handful of recipes share still says something */
const imaginedRecipes = 20;

/**
 * How telling each food is, from 1 for one that hardly any recipe uses down to about 0.1 for one in every second recipe
 * (onions, garlic). A food counts as used where one of its kinds or a broader food of it is, as those match it too.
 */
function foodWeights(recipes: readonly ComparedRecipe[], parentOf: ParentOf): (food: string) => number {
  const direct = new Map<string, number>();
  const withKinds = new Map<string, number>();
  const count = (counts: Map<string, number>, food: string) => counts.set(food, (counts.get(food) ?? 0) + 1);
  for (const { foods } of recipes) {
    for (const food of foods) count(direct, food);
    for (const food of new Set(foods.flatMap((id) => lineOf(id, parentOf)))) count(withKinds, food);
  }
  const total = recipes.length + imaginedRecipes;
  const weights = new Map<string, number>();
  return (food) => {
    const known = weights.get(food);
    if (known !== undefined) return known;
    const uses = lineOf(food, parentOf).slice(1).reduce((sum, broader) => sum + (direct.get(broader) ?? 0), withKinds.get(food) ?? 0);
    const weight = Math.log(total / Math.min(Math.max(uses, 1), recipes.length)) / Math.log(total);
    weights.set(food, weight);
    return weight;
  };
}

/** How telling a category is, from 1 for one no other recipe is in down to 0: the part of the other recipes that is not in it, squared so that broad ones (dinner) say little */
function categoryWeights(recipes: readonly ComparedRecipe[]): (categoryId: string) => number {
  const uses = new Map<string, number>();
  for (const { categoryIds } of recipes) {
    for (const id of categoryIds) uses.set(id, (uses.get(id) ?? 0) + 1);
  }
  // The two recipes being compared are in it either way
  return (id) => (1 - Math.max((uses.get(id) ?? 0) - 2, 0) / recipes.length) ** 2;
}

/** 1 for the same time, 0 from twice or half of it on, and when one is not filled in */
function timeLikeness(a: number, b: number): number {
  if (a <= 0 || b <= 0) return 0;
  return Math.max(0, 1 - Math.abs(Math.log2(a / b)));
}

/** The first foods to name, leaving out one that is a kind of a food named already, or the other way round ("onion, red onion") */
function namedFoods(foods: readonly string[], parentOf: ParentOf): string[] {
  const named: string[] = [];
  for (const food of foods) {
    if (named.length < maxSharedFoods && !coveredBy(food, named, parentOf)) named.push(food);
  }
  return named;
}

/**
 * The recipes most like the picked ones, best first, those under `similarThreshold` left out. A recipe is compared with each picked one by
 * the foods they share (weighed by how telling each is, against all foods of both), the most telling category they
 * share, and how close their total times are. Its best comparison counts, plus a little for being like several.
 * With `listed` only recipes of those ids are answered; the others still say how telling foods and categories are.
 */
export function rankSimilar(picked: readonly ComparedRecipe[], others: readonly ComparedRecipe[], parentOf: ParentOf, listed?: ReadonlySet<string>): SimilarRecipe[] {
  const all = [...picked, ...others];
  const weightOf = foodWeights(all, parentOf);
  const categoryWeightOf = categoryWeights(all);
  // A recipe of which hardly anything is known is not the same as another just because its one onion is
  const totalOf = (foods: readonly string[]) => Math.max(1, foods.reduce((sum, food) => sum + weightOf(food), 0));
  // For each picked recipe, which of its foods every other food stands for, so comparing is only looking up
  const everyFood = [...new Set(all.flatMap(({ foods }) => foods))];
  const picks = picked.map((recipe) => ({
    recipe,
    total: totalOf(recipe.foods),
    standsFor: new Map(everyFood.flatMap((food) => {
      const matched = recipe.foods.filter((own) => sameFamily(own, food, parentOf));
      return matched.length > 0 ? [[food, matched] as const] : [];
    })),
  }));

  const found: (SimilarRecipe & { title: string })[] = [];
  for (const other of others) {
    if (listed && !listed.has(other.id)) continue;
    const total = totalOf(other.foods);
    let best = { score: 0, shared: [] as string[] };
    let sum = 0;
    for (const pick of picks) {
      const shared = other.foods.filter((food) => pick.standsFor.has(food));
      const matched = new Set(shared.flatMap((food) => pick.standsFor.get(food)!));
      const sharedWeight = [...shared, ...matched].reduce((weight, food) => weight + weightOf(food), 0);
      const category = Math.max(0, ...other.categoryIds.filter((id) => pick.recipe.categoryIds.includes(id)).map(categoryWeightOf));
      const score = (foodPart * sharedWeight) / (pick.total + total) + categoryPart * category + timePart * timeLikeness(pick.recipe.totalTime, other.totalTime);
      sum += score;
      if (score > best.score) best = { score, shared };
    }
    if (best.score < similarThreshold) continue;
    const shares = namedFoods(best.shared.sort((a, b) => weightOf(b) - weightOf(a) || a.localeCompare(b)), parentOf);
    found.push({ id: other.id, title: other.title, score: best.score + Math.min(severalPart, severalPart * (sum - best.score)), shares });
  }
  return found
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    .map(({ id, score, shares }) => ({ id, score, shares }));
}
