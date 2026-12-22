import type { Food } from "@risu/shared/foods/foodData";
import type { Ingredient } from "@risu/shared/recipe";
import type { ShoppingFood, ShoppingItem, ShoppingList, StoredShoppingGroup, StoredShoppingItem } from "@risu/shared/shopping";
import type { DbCtx } from "../../context";
import { foodLanguages } from "@risu/shared/foods/foodData";
import { foodOfIngredient } from "@risu/shared/foods/linkRules";
import { normalizeText } from "@risu/shared/shopping";
import { eq, inArray } from "drizzle-orm";
import { recipes, user as userTable } from "../../db/schema";
import { getCatalog } from "../foods/catalog";

/** The list as it is stored, before the foods are worked out */
export type StoredShoppingList = Omit<ShoppingList, "recipes" | "manual"> & { recipes: StoredShoppingGroup[]; manual: StoredShoppingItem[] };

/** What an item needs of its recipe: the language and the ingredients by id */
interface ItemRecipe {
  language: string;
  ingredients: Map<string, Ingredient>;
}

const shoppingFoodOf = (food: Food): ShoppingFood => ({
  id: food.id,
  aisle: food.aisle,
  names: Object.fromEntries(foodLanguages.map((language) => [language, { name: food.names[language].name, plural: food.names[language].plural }])) as ShoppingFood["names"],
});

/**
 * The list as the API answers it: each item with the food it stands for (see `foodOfIngredient`), from the food list
 * as it is now. A recipe's item follows its ingredient's `food` while the recipe still has the ingredient under the
 * same name, and is matched in the recipe's language; otherwise, and for manual items, its name is matched in the
 * language of the user who asks (in every language when they have none set). The items stay a snapshot: the food only
 * tells the client which line an item joins and where it is in the shop.
 */
export function withFoods(ctx: DbCtx, userId: string, list: StoredShoppingList): ShoppingList {
  const catalog = getCatalog(ctx);
  const userLanguage = ctx.db.select({ locale: userTable.locale }).from(userTable).where(eq(userTable.id, userId)).get()?.locale ?? undefined;
  const recipeIds = [...new Set(list.recipes.flatMap((group) => (group.recipeId ? [group.recipeId] : [])))];
  const rows = recipeIds.length === 0 ? [] : ctx.db.select({ id: recipes.id, language: recipes.language, ingredientCategories: recipes.ingredientCategories }).from(recipes).where(inArray(recipes.id, recipeIds)).all();
  const recipesById = new Map(rows.map((row): [string, ItemRecipe] => [row.id, { language: row.language, ingredients: new Map(row.ingredientCategories.flatMap((category) => category.ingredients).map((ingredient) => [ingredient.id, ingredient])) }]));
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
      const recipe = group.recipeId ? recipesById.get(group.recipeId) : undefined;
      return { ...group, items: group.items.map((item) => withFood(item, recipe)) };
    }),
    manual: list.manual.map((item) => withFood(item, undefined)),
  };
}
