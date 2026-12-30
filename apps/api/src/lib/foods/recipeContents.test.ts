import type { FoodContent } from "@risu/shared/foods/contents";
import type { Ingredient } from "@risu/shared/recipe";
import { namesOf } from "@risu/shared/foods/foodData";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { foodMatchLanguages } from "@risu/shared/foods/languages";
import { foodNameKey } from "@risu/shared/foods/normalize";
import { noFood } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { builtInFoods } from "./builtInFoods";
import { buildCatalog } from "./catalog";
import { contentsOfIngredient, contentsOfRecipe } from "./recipeContents";

const catalog = buildCatalog(builtInFoods(), []);
const ingredient = (name: string, food?: string): Ingredient => ({ id: name, name, amount: 0, unit: "", ...(food && { food }) });

describe("what an ingredient contains, by the built-in foods", () => {
  it("is what its food contains for every name of a food", () => {
    const wrong = catalog.foods.flatMap((food) =>
      foodLanguages.flatMap((language) => namesOf(food.names[language]).filter((name) => contentsOfIngredient(catalog, ingredient(name), language).join() !== catalog.containsOf(food.id)!.join()))
    );
    expect(wrong).toEqual([]);
  });

  it.each<[string, string, FoodContent[]]>([
    ["walnut bread", "en", ["gluten", "nuts"]],
    ["hazelnut chocolate", "en", ["nuts", "soy", "milk"]],
    ["corn flour", "en", []],
    ["wild rice", "en", []],
    ["lemon rind", "en", []],
    ["Barramundi", "en", ["fish"]],
    ["Conchs", "en", ["molluscs"]],
    ["Pigs Trotters", "en", ["meat"]],
    ["Frogs Legs", "en", ["meat"]],
    ["meringue nests", "en", ["egg"]],
    ["Hazlenuts", "en", ["nuts"]],
    ["Zimtschnecken", "de", []],
    ["kidney beans", "en", []],
    ["egg noodles", "en", ["gluten", "egg"]],
    ["Walnussbrötchen", "de", ["gluten", "nuts"]],
    ["Käsesauce", "de", ["milk"]],
    ["Parmesanrinde", "de", ["milk"]],
    ["Butternusskürbis", "de", []],
    ["Sellerie", "de", ["celery"]],
    ["Sojajoghurt", "de", ["soy"]],
    ["Hackfleischersatz", "de", []],
    ["Veggiehack", "de", []],
    ["Tofuschnitzel", "de", ["soy"]],
    ["Fruchtfleisch einer Mango", "de", []],
    ["Wildkräuter", "de", []],
    ["Wildlachs", "de", ["fish"]],
    ["Lupinenmehl", "de", ["lupin"]],
    ["Roggen", "de", ["gluten"]],
    ["buttercup squash", "en", []],
    ["butterleaf lettuce", "en", []],
    ["speckled beans", "en", []],
    ["cauliflower steak", "en", []],
    ["mixed nut butter", "en", ["nuts"]],
  ])("of %j (%s) is %j", (name, language, expected) => {
    expect(contentsOfIngredient(catalog, ingredient(name), language)).toEqual(expected);
  });

  it("follows a chosen food, and the name where a person chose none", () => {
    expect(contentsOfIngredient(catalog, ingredient("Butter", "vegan-butter"), "en")).toEqual([]);
    expect(contentsOfIngredient(catalog, ingredient("walnut bread", "bread"), "en")).toEqual(["gluten", "nuts"]);
    expect(contentsOfIngredient(catalog, ingredient("walnut bread", noFood), "en")).toEqual(["gluten", "nuts"]);
  });
});

describe("the names that are no foods", () => {
  it.each(foodLanguages)("are not foods of the list (%s)", (language) => {
    const names = foodMatchLanguages[language].contentNames.flatMap((group) => group.names);
    const known = new Set(catalog.foods.flatMap((food) => namesOf(food.names[language])).map(foodNameKey));
    expect(names.filter((name) => known.has(foodNameKey(name)))).toEqual([]);
    expect(new Set(names).size).toBe(names.length);
  });
});

describe("contentsOfRecipe", () => {
  it("joins all ingredients, each content once", () => {
    const groups = [["butter", "flour"], ["milk", "unheard of paste"]].map((names) => ({ name: "", ingredients: names.map((name) => ingredient(name)) }));
    expect(contentsOfRecipe(catalog, { language: "en", ingredientCategories: groups })).toEqual(["gluten", "milk"]);
  });
});
