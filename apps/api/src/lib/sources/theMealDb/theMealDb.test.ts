import { describe, expect, it } from "bun:test";
import { mealOf } from "../../../test/sourceHelpers";
import { toFoundRecipe } from "./theMealDb";

describe("toFoundRecipe", () => {
  it("reads a meal, with a link back and the main dish as lunch and dinner", () => {
    const { recipe, entry, pictures, originalUrl } = toFoundRecipe(mealOf("7", "Beef pie", { strYoutube: "https://www.youtube.com/watch?v=1" }))!;
    expect(recipe).toMatchObject({
      id: "7",
      title: "Beef pie",
      language: "en",
      ownerName: "TheMealDB",
      categories: ["Lunch", "Dinner", "Beef", "British"],
      prepTime: 0,
      cookingTime: 0,
      difficulty: 0,
      amountsTo: { amount: 0, unit: "" },
      createdAt: "2024-05-01T10:00:00.000Z",
      sources: [{ name: "TheMealDB", url: "https://www.themealdb.com/meal/7" }, { name: "cook.example.net", url: "https://www.cook.example.net/beef" }, { name: "YouTube", url: "https://www.youtube.com/watch?v=1" }],
    });
    expect(recipe.ingredientCategories[0]!.ingredients).toEqual([{ id: "i1", name: "Beef", amount: 500, unit: "g" }, { id: "i2", name: "Salt", amount: 0, unit: "", info: "To taste" }]);
    expect(entry.ingredients).toEqual(["Beef", "Salt"]);
    expect(pictures).toEqual({ cover: "https://pictures.example.net/7.jpg", coverThumb: "https://pictures.example.net/7.jpg/medium", steps: {} });
    expect(originalUrl).toBe("https://www.themealdb.com/meal/7");
  });

  it("gets along without a picture, date, area and a category that says something", () => {
    const { recipe } = toFoundRecipe(mealOf("7", "Porridge", { strCategory: "Miscellaneous", strArea: null, strMealThumb: null, dateModified: null }))!;
    expect(recipe).toMatchObject({ categories: [], hasCover: false, createdAt: "2016-01-01T00:00:00.000Z" });
  });

  it("drops links that are no web addresses", () => {
    const { recipe, pictures } = toFoundRecipe(mealOf("7", "Beef pie", { strSource: "javascript:alert(1)", strMealThumb: "file:///etc/passwd" }))!;
    expect(recipe.sources).toHaveLength(1);
    expect(pictures.cover).toBeNull();
  });

  it("refuses what is no meal", () => {
    expect(toFoundRecipe({ idMeal: "../7", strMeal: "Beef pie" })).toBeUndefined();
    expect(toFoundRecipe(mealOf("7", ""))).toBeUndefined();
  });

  it("changes the version with the recipe only", () => {
    const version = (changes = {}) => toFoundRecipe(mealOf("7", "Beef pie", changes))!.entry.version;
    expect(version()).toBe(version());
    expect(version({ strMeasure1: "400g" })).not.toBe(version());
  });
});
