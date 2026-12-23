import { mealOf, mealShares, servingsFor } from "./meals";

describe("mealOf", () => {
  it.each([
    [["Breakfast"], "breakfast"],
    [["Frühstück"], "breakfast"],
    [["FRUHSTUCK"], "breakfast"],
    [["Sunday brunch"], "breakfast"],
    [["Lunch"], "lunch"],
    [["Mittagessen"], "lunch"],
    [["Dinner"], "dinner"],
    [["Abendbrot"], "dinner"],
    [["Desserts"], "snack"],
    [["Kuchen & Torten"], "snack"],
    [["Getränke"], "main"],
    [["Getränk"], "snack"],
    [["Süßes"], "snack"],
    [["Sweets", "Cake"], "snack"],
    [["Dinner", "Italian"], "dinner"],
  ] as const)("reads %j as %s", (names, meal) => {
    expect(mealOf([...names])).toBe(meal);
  });

  it("makes lunch and dinner, nothing, or other mixes a main meal", () => {
    expect(mealOf(["Lunch", "Dinner"])).toBe("main");
    expect(mealOf([])).toBe("main");
    expect(mealOf(["Italian", "Pasta"])).toBe("main");
    expect(mealOf(["Breakfast", "Dessert"])).toBe("main");
  });

  it("matches whole words only", () => {
    expect(mealOf(["Snackbar classics"])).toBe("main");
    expect(mealOf(["Pancakes"])).toBe("main");
  });
});

describe("servingsFor", () => {
  it("fills the meal's share of the day, to the nearest half", () => {
    // 2390 × 0.35 = 836.5 kcal; ÷ 520 = 1.6
    expect(servingsFor(520, { kcal: 2390 }, "dinner")).toBe(1.5);
    expect(servingsFor(520, { kcal: 2390 }, "main")).toBe(1.5);
    // 2390 × 0.25 = 597.5; ÷ 300 = 2.0
    expect(servingsFor(300, { kcal: 2390 }, "breakfast")).toBe(2);
    // 2000 × 0.1 = 200; ÷ 80 = 2.5
    expect(servingsFor(80, { kcal: 2000 }, "snack")).toBe(2.5);
  });

  it("suggests at least half a serving", () => {
    expect(servingsFor(1500, { kcal: 1800 }, "snack")).toBe(0.5);
    expect(servingsFor(0, { kcal: 1800 }, "dinner")).toBe(0.5);
  });

  it("gives every meal a share", () => {
    expect(mealShares).toEqual({ breakfast: 0.25, lunch: 0.35, dinner: 0.35, main: 0.35, snack: 0.1 });
  });
});
