import { mainMealShare, mealShareOf, servingsFor } from "./meals";

describe("mealShareOf", () => {
  it("takes the largest share among the categories that have one, with that category's name", () => {
    expect(mealShareOf([{ name: "Dessert", mealShare: 10 }, { name: "Morgens", mealShare: 25 }, { name: "Quick & Easy", mealShare: null }])).toEqual({ name: "Morgens", share: 25 });
  });

  it("names every category with the same largest share, by name, whatever order the recipe lists them in", () => {
    expect(mealShareOf([{ name: "Lunch", mealShare: 35 }, { name: "Dinner", mealShare: 35 }, { name: "Dessert", mealShare: 10 }])).toEqual({ name: "Dinner / Lunch", share: 35 });
    expect(mealShareOf([{ name: "Dinner", mealShare: 35 }, { name: "Lunch", mealShare: 35 }])).toEqual({ name: "Dinner / Lunch", share: 35 });
  });

  it("is a main meal at 35% without a category that has a share", () => {
    expect(mainMealShare).toBe(35);
    expect(mealShareOf([])).toEqual({ name: null, share: 35 });
    expect(mealShareOf([{ name: "Italian", mealShare: null }])).toEqual({ name: null, share: 35 });
  });

  it("takes a share below the main meal's when it is the only one", () => {
    expect(mealShareOf([{ name: "Snacks", mealShare: 10 }, { name: "Vegan", mealShare: null }])).toEqual({ name: "Snacks", share: 10 });
  });
});

describe("servingsFor", () => {
  it("fills the share of the day, to the nearest half", () => {
    // 2390 × 0.35 = 836.5 kcal; ÷ 520 = 1.6
    expect(servingsFor(520, { kcal: 2390 }, 35)).toBe(1.5);
    // 2390 × 0.25 = 597.5; ÷ 300 = 2.0
    expect(servingsFor(300, { kcal: 2390 }, 25)).toBe(2);
    // 2000 × 0.1 = 200; ÷ 80 = 2.5
    expect(servingsFor(80, { kcal: 2000 }, 10)).toBe(2.5);
    // 2000 × 0.4 = 800; ÷ 200 = 4
    expect(servingsFor(200, { kcal: 2000 }, 40)).toBe(4);
  });

  it("suggests at least half a serving", () => {
    expect(servingsFor(1500, { kcal: 1800 }, 10)).toBe(0.5);
    expect(servingsFor(0, { kcal: 1800 }, 35)).toBe(0.5);
  });
});
