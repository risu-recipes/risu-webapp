import type { RecipeDraft } from "../../models/recipe";
import type {
  BackupRecipe,
} from "./recoverRecipeUtil";
import { afterEach, describe, expect, it } from "vitest";
import { getDefaultRecipe } from "../../models/recipe";
import {
  backupRecipe,
  changingBackups,
  clearRecipeBackups,
  formatBackupLabel,
  getBackupedRecipes,
  listBackups,
  mergeBackup,
  recoverRecipe,
  upsertBackup,
} from "./recoverRecipeUtil";

const current: RecipeDraft = {
  ...getDefaultRecipe(),
  language: "de",
  title: "Current",
  visibility: "public",
  sources: [{ name: "Current source", url: "" }],
};

describe("mergeBackup", () => {
  it("takes the content of the backup", () => {
    const backup = { ...getDefaultRecipe(), title: "Backup", note: "Salt" };
    const result = mergeBackup(current, backup);
    expect(result.title).toBe("Backup");
    expect(result.note).toBe("Salt");
  });

  it("keeps language and visibility of the current recipe", () => {
    const backup = { ...getDefaultRecipe(), language: "en", visibility: "private" as const };
    expect(mergeBackup(current, backup)).toMatchObject({ language: "de", visibility: "public" });
  });

  it("reads the 0 of an older backup as not rated, and keeps the rating when the backup has none", () => {
    expect(mergeBackup(current, { rating: 0 }).rating).toBeNull();
    expect(mergeBackup(current, { rating: 4 }).rating).toBe(4);
    expect(mergeBackup({ ...current, rating: 2 }, { title: "Old" }).rating).toBe(2);
  });

  it("cleans up the sources of the backup", () => {
    const backup = {
      ...getDefaultRecipe(),
      sources: [{ name: " A ", url: "" }, { name: "", url: "" }],
    };
    expect(mergeBackup(current, backup).sources).toEqual([{ name: "A", url: "" }]);
  });

  it("does not crash on an old backup without newer fields", () => {
    const result = mergeBackup(current, { title: "Old", ingredientCategories: undefined });
    expect(result.title).toBe("Old");
    expect(result.sources).toEqual(current.sources);
    expect(result.ingredientCategories).toEqual([]);
    expect(result.amountsTo).toEqual(current.amountsTo);
  });
});

const titled = (title: string): RecipeDraft => ({ ...getDefaultRecipe(), title });
const backup = (id: string, title: string, timestamp: number, recipeId: string | null = null): BackupRecipe => ({
  id,
  recipeId,
  recipe: titled(title),
  timestamp,
});

describe("upsertBackup", () => {
  it("appends a new backup", () => {
    const result = upsertBackup([backup("a", "Soup", 1)], titled("Cake"), null, "b", 2);
    expect(result.map((b) => b.id)).toEqual(["a", "b"]);
    expect(result[1]).toMatchObject({ id: "b", recipeId: null, timestamp: 2 });
  });

  it("replaces the backup of a new recipe with the same title", () => {
    const result = upsertBackup([backup("a", "Soup", 1), backup("b", "Cake", 2)], titled("Soup"), null, "c", 3);
    expect(result.map((b) => b.id)).toEqual(["b", "c"]);
  });

  it("keeps one backup per saved recipe, whatever its title, and leaves new recipes with that title alone", () => {
    const list = [backup("a", "Soup", 1, "r1"), backup("b", "Stew", 2), backup("c", "Cake", 3, "r2")];
    const result = upsertBackup(list, titled("Stew"), "r1", "d", 4);
    expect(result.map((b) => b.id)).toEqual(["b", "c", "d"]);
  });

  it("keeps only the last 5, dropping the oldest", () => {
    const full = ["a", "b", "c", "d", "e"].map((id, i) => backup(id, `T${id}`, i));
    const result = upsertBackup(full, titled("New"), null, "f", 10);
    expect(result.map((b) => b.id)).toEqual(["b", "c", "d", "e", "f"]);
  });

  it("does not change the given list", () => {
    const list = [backup("a", "Soup", 1)];
    upsertBackup(list, titled("Soup"), null, "b", 2);
    expect(list.map((b) => b.id)).toEqual(["a"]);
  });
});

describe("listBackups", () => {
  it("lists title and timestamp, newest first", () => {
    const result = listBackups([backup("a", "Old", 1), backup("b", "New", 5), backup("c", "Mid", 3)], null);
    expect(result).toEqual([
      { id: "b", title: "New", timestamp: 5 },
      { id: "c", title: "Mid", timestamp: 3 },
      { id: "a", title: "Old", timestamp: 1 },
    ]);
  });

  it("offers a saved recipe only its own backup, and a new recipe only those of new recipes", () => {
    const list = [backup("a", "Soup", 1, "r1"), backup("b", "Stew", 2), backup("c", "Cake", 3, "r2")];
    expect(listBackups(list, "r1").map((b) => b.id)).toEqual(["a"]);
    expect(listBackups(list, null).map((b) => b.id)).toEqual(["b"]);
  });

  it("is empty without backups", () => {
    expect(listBackups([], null)).toEqual([]);
  });
});

describe("formatBackupLabel", () => {
  it("shows the title and how long ago it was saved", () => {
    const now = 10 * 60 * 1000;
    expect(formatBackupLabel({ title: "Soup", timestamp: now - 5 * 60 * 1000 }, now)).toBe("Soup - 5 mins");
    expect(formatBackupLabel({ title: "Soup", timestamp: now - 60 * 1000 }, now)).toBe("Soup - 1 min");
  });
});

describe("backups in localStorage", () => {
  afterEach(() => localStorage.clear());

  it("stores a backup and finds it again by id", () => {
    backupRecipe("u1", null, titled("Soup"));
    const [stored] = getBackupedRecipes("u1", null);
    expect(stored.title).toBe("Soup");
    expect(recoverRecipe("u1", stored.id)?.title).toBe("Soup");
    expect(recoverRecipe("u1", "unknown")).toBeUndefined();
  });

  it("keeps the backups of each account apart", () => {
    backupRecipe("u1", null, titled("Soup"));
    expect(getBackupedRecipes("u2", null)).toEqual([]);
    const [stored] = getBackupedRecipes("u1", null);
    expect(recoverRecipe("u2", stored.id)).toBeUndefined();
  });

  it("forgets every account's backups, and those of older versions", () => {
    backupRecipe("u1", null, titled("Soup"));
    backupRecipe("u2", "r1", titled("Cake"));
    localStorage.setItem("RecentRecipe", "[]");
    localStorage.setItem("language", "de");
    clearRecipeBackups();
    expect(Object.keys(localStorage)).toEqual(["language"]);
  });

  it("treats corrupt JSON as no backups", () => {
    localStorage.setItem("RecentRecipe:u1", "{not json");
    expect(getBackupedRecipes("u1", null)).toEqual([]);
    expect(recoverRecipe("u1", "a")).toBeUndefined();
  });

  it("ignores stored data of the wrong shape", () => {
    localStorage.setItem("RecentRecipe:u1", JSON.stringify({ a: 1 }));
    expect(getBackupedRecipes("u1", null)).toEqual([]);
    localStorage.setItem("RecentRecipe:u1", JSON.stringify([null, { id: "a" }, backup("b", "Ok", 1)]));
    expect(getBackupedRecipes("u1", null).map((b) => b.id)).toEqual(["b"]);
  });

  it("starts over from corrupt storage when backing up", () => {
    localStorage.setItem("RecentRecipe:u1", "garbage");
    backupRecipe("u1", null, titled("Soup"));
    expect(getBackupedRecipes("u1", null).map((b) => b.title)).toEqual(["Soup"]);
  });
});

describe("changingBackups", () => {
  const backup = (recipe: RecipeDraft, id = "b"): BackupRecipe => ({ id, recipeId: null, recipe, timestamp: 1 });

  it("leaves out a backup that merges into the same recipe", () => {
    const same = backup({ ...current, language: "en", visibility: "private" }, "same");
    const other = backup({ ...current, note: "Salt" }, "other");
    expect(changingBackups([same, other], current).map((b) => b.id)).toEqual(["other"]);
  });

  it("follows the current recipe", () => {
    const b = backup({ ...current, note: "Salt" });
    expect(changingBackups([b], current)).toHaveLength(1);
    expect(changingBackups([b], { ...current, note: "Salt" })).toHaveLength(0);
  });
});
