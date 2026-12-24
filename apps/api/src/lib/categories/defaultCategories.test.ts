import { afterEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { createContext } from "../../createContext";
import { closeDatabase } from "../../db/connection";
import { categories } from "../../db/schema";
import { createTestContext } from "../../test/createTestContext";
import { updateSettings } from "../instance/settings";
import { listCategories } from "./categories";
import { defaultSlotOf, seedDefaultCategories } from "./defaultCategories";

let test: ReturnType<typeof createTestContext>;

afterEach(() => {
  test.cleanup();
});

describe("default categories", () => {
  it("are created on a fresh instance, with their shares of the day", () => {
    test = createTestContext();
    expect(listCategories(test.ctx.db)).toEqual([
      expect.objectContaining({ name: "Breakfast", icon: "egg", tint: "breakfast", mealShare: 25 }),
      expect.objectContaining({ name: "Dessert", icon: "dessert", tint: "dessert", mealShare: 10 }),
      expect.objectContaining({ name: "Dinner", icon: "main", tint: "dinner", mealShare: 35 }),
      expect.objectContaining({ name: "Lunch", icon: "salad", tint: "lunch", mealShare: 35 }),
    ]);
  });

  it("are named in the instance language from the config", () => {
    test = createTestContext({ RISU_DEFAULTS_LANGUAGE: "de" });
    expect(listCategories(test.ctx.db).map((category) => category.name)).toEqual(["Abendessen", "Frühstück", "Mittagessen", "Nachtisch"]);
  });

  it("follow a change of the instance language while nobody renamed them", () => {
    test = createTestContext();
    const lunch = listCategories(test.ctx.db).find((category) => category.name === "Lunch")!;
    test.ctx.db.update(categories).set({ name: "Midday" }).where(eq(categories.id, lunch.id)).run();
    updateSettings(test.ctx, { defaultLanguage: "de" });
    expect(listCategories(test.ctx.db).map((category) => category.name)).toEqual(["Abendessen", "Frühstück", "Midday", "Nachtisch"]);
    updateSettings(test.ctx, { defaultLanguage: "en" });
    expect(listCategories(test.ctx.db).map((category) => category.name)).toEqual(["Breakfast", "Dessert", "Dinner", "Midday"]);
  });

  it("are created once: not again at the next start, also not after the admin deleted them all", () => {
    test = createTestContext();
    seedDefaultCategories(test.ctx.db, "en");
    expect(listCategories(test.ctx.db)).toHaveLength(4);
    test.ctx.db.delete(categories).run();
    seedDefaultCategories(test.ctx.db, "en");
    expect(listCategories(test.ctx.db)).toHaveLength(0);
  });

  it("are not added next to categories that exist already", () => {
    test = createTestContext();
    test.ctx.db.delete(categories).run();
    test.ctx.db.$client.run("DELETE FROM instance_settings WHERE key = 'categoriesSeeded'");
    test.ctx.db.insert(categories).values({ name: "Mine", icon: "pot", tint: null }).run();
    seedDefaultCategories(test.ctx.db, "en");
    expect(listCategories(test.ctx.db).map((category) => category.name)).toEqual(["Mine"]);
  });

  it("stay deleted across a restart of the app on the same database", () => {
    test = createTestContext();
    test.ctx.db.delete(categories).run();
    const restarted = createContext(test.ctx.config);
    expect(listCategories(restarted.ctx.db)).toHaveLength(0);
    closeDatabase(restarted.ctx.db);
  });
});

describe("defaultSlotOf", () => {
  it("knows the default categories in every language, however they are typed", () => {
    expect(["Dinner", " abendessen ", "BREAKFAST", "Mittagessen"].map(defaultSlotOf)).toEqual(["dinner", "dinner", "breakfast", "lunch"]);
  });

  it("is undefined for a category that belongs to no meal", () => {
    expect(defaultSlotOf("Dessert")).toBeUndefined();
    expect(defaultSlotOf("Dinner party")).toBeUndefined();
  });
});
