import type { Food } from "@risu/shared/foods/foodData";
import type { Ingredient } from "@risu/shared/recipe";
import type { ShoppingFood, ShoppingItem, ShoppingList, StoredShoppingGroup, StoredShoppingItem } from "@risu/shared/shopping";
import type { DbCtx } from "../../context";
import { foodOfIngredient } from "@risu/shared/foods/linkRules";
import { mapNames } from "@risu/shared/foods/search";
import { normalizeText } from "@risu/shared/shopping";
import { eq, inArray } from "drizzle-orm";
import { peerRecipes, recipes, user as userTable } from "../../db/schema";
import { getCatalog } from "../foods/catalog";
import { refOf, splitRef } from "../recipes/recipeRef";

/** Before the foods are worked out */
export type StoredShoppingList = Omit<ShoppingList, "recipes" | "manual"> & { recipes: StoredShoppingGroup[]; manual: StoredShoppingItem[] };

interface ItemRecipe {
  language: string;
  ingredients: Map<string, Ingredient>;
}

const shoppingFoodOf = (food: Food): ShoppingFood => ({
  id: food.id,
  aisle: food.aisle,
  names: mapNames(food.names, ({ name, plural }) => ({ name, plural })),
});

/**
 * Adds the food each item stands for. A recipe's item follows its ingredient's `food` while the names match;
 * otherwise the name is matched in the recipe's language, and for manual items in the user's (or in all)
 */
export function withFoods(ctx: DbCtx, userId: string, list: StoredShoppingList): ShoppingList {
  const catalog = getCatalog(ctx);
  const userLanguage = ctx.db.select({ locale: userTable.locale }).from(userTable).where(eq(userTable.id, userId)).get()?.locale ?? undefined;
  const recipeIds = [...new Set(list.recipes.flatMap((group) => (group.recipeId ? [group.recipeId] : [])))];
  const rows = ctx.db.select({ id: recipes.id, language: recipes.language, ingredientCategories: recipes.ingredientCategories }).from(recipes).where(inArray(recipes.id, recipeIds)).all();
  const recipesById = new Map(rows.map((row): [string, ItemRecipe] => [row.id, { language: row.language, ingredients: new Map(row.ingredientCategories.flatMap((category) => category.ingredients).map((ingredient) => [ingredient.id, ingredient])) }]));
  const outsideIds = list.recipes.flatMap(({ outsideRef }) => (outsideRef ? [splitRef(outsideRef).recipeId] : []));
  const listed = ctx.db.select({ peerKey: peerRecipes.peerKey, recipeId: peerRecipes.recipeId, language: peerRecipes.language }).from(peerRecipes).where(inArray(peerRecipes.recipeId, outsideIds)).all();
  // Their ids of foods mean nothing here, so only the language helps
  for (const { peerKey, recipeId, language } of listed) recipesById.set(refOf(recipeId, peerKey), { language, ingredients: new Map() });
  const shown = new Map<string, ShoppingFood>();
  const withFood = (item: StoredShoppingItem, recipe: ItemRecipe | undefined): ShoppingItem => {
    const ingredient = recipe && item.ingredientId ? recipe.ingredients.get(item.ingredientId) : undefined;
    const food = ingredient && normalizeText(ingredient.name) === normalizeText(item.name) ? ingredient.food : undefined;
    const linked = foodOfIngredient(catalog, { name: item.name, amount: item.amount ?? undefined, unit: item.unit, food }, recipe?.language ?? userLanguage)?.food;
    if (!linked) return { ...item, food: null };
    if (!shown.has(linked.id)) shown.set(linked.id, shoppingFoodOf(linked));
    return { ...item, food: shown.get(linked.id)! };
  };
  return {
    ...list,
    recipes: list.recipes.map((group) => {
      const recipe = recipesById.get(group.recipeId ?? group.outsideRef ?? "");
      return { ...group, items: group.items.map((item) => withFood(item, recipe)) };
    }),
    manual: list.manual.map((item) => withFood(item, undefined)),
  };
}
