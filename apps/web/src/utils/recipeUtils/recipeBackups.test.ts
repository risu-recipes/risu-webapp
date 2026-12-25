import type {
  BackupRecipe,
} from "./recipeBackups";
import type { RecipeDraft } from "@/models/recipe";
import { afterEach, describe, expect, it } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import {
  backupRecipe,
  changingBackups,
  clearRecipeBackups,
  detachBackup,
  forgetSavedDraft,
  formatBackupLabel,
  getBackupDrafts,
  listBackups,
  mergeBackup,
  recoverRecipe,
  upsertBackup,
} from "./recipeBackups";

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

  it("takes the rating of the backup, and keeps the one there is when the backup has none", () => {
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
    const result = upsertBackup([backup("a", "Soup", 1)], backup("b", "Cake", 2));
    expect(result.map((b) => b.id)).toEqual(["a", "b"]);
    expect(result[1]).toMatchObject({ id: "b", recipeId: null, timestamp: 2 });
  });

  it("replaces the backup of a new recipe with the same title", () => {
    const result = upsertBackup([backup("a", "Soup", 1), backup("b", "Cake", 2)], backup("c", "Soup", 3));
    expect(result.map((b) => b.id)).toEqual(["b", "c"]);
  });

  it("keeps one backup per saved recipe, whatever its title, and leaves new recipes with that title alone", () => {
    const list = [backup("a", "Soup", 1, "r1"), backup("b", "Stew", 2), backup("c", "Cake", 3, "r2")];
    const result = upsertBackup(list, backup("d", "Stew", 4, "r1"));
    expect(result.map((b) => b.id)).toEqual(["b", "c", "d"]);
  });

  it("keeps only the last 5, dropping the oldest", () => {
    const full = ["a", "b", "c", "d", "e"].map((id, i) => backup(id, `T${id}`, i));
    const result = upsertBackup(full, backup("f", "New", 10));
    expect(result.map((b) => b.id)).toEqual(["b", "c", "d", "e", "f"]);
  });

  it("does not change the given list", () => {
    const list = [backup("a", "Soup", 1)];
    upsertBackup(list, backup("b", "Soup", 2));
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
    expect(formatBackupLabel({ title: "Soup", timestamp: now - 5 * 60 * 1000 }, now)).toBe("Soup - 5 minutes ago");
    expect(formatBackupLabel({ title: "Soup", timestamp: now - 60 * 1000 }, now)).toBe("Soup - 1 minute ago");
  });
});

describe("backups on the device", () => {
  afterEach(() => localStorage.clear());

  it("stores a backup and finds it again by id", () => {
    backupRecipe("u1", { recipeId: null, recipe: titled("Soup") });
    const [stored] = getBackupDrafts("u1", null);
    expect(stored.recipe.title).toBe("Soup");
    expect(recoverRecipe("u1", stored.id)?.title).toBe("Soup");
    expect(recoverRecipe("u1", "unknown")).toBeUndefined();
  });

  it("turns the draft of a recipe that is gone into one of a new recipe", () => {
    backupRecipe("u1", { recipeId: "r1", recipe: titled("Soup") });
    backupRecipe("u1", { recipeId: "r2", recipe: titled("Cake") });
    const [{ id }] = getBackupDrafts("u1", "r1");
    detachBackup("u1", id);
    expect(getBackupDrafts("u1", "r1")).toEqual([]);
    expect(getBackupDrafts("u1", null).map((b) => b.recipe.title)).toEqual(["Soup"]);
    expect(getBackupDrafts("u1", "r2").map((b) => b.recipe.title)).toEqual(["Cake"]);
  });

  it("drops the backup a saved new recipe was restored from, and keeps the other drafts of its tries as drafts of another one", () => {
    const restored = backupRecipe("u1", { recipeId: null, createId: "try-1", recipe: titled("Soup") });
    backupRecipe("u1", { recipeId: null, createId: "try-1", recipe: titled("Soup with rice") });
    backupRecipe("u1", { recipeId: null, createId: "try-2", recipe: titled("Cake") });
    forgetSavedDraft("u1", { createId: "try-1", restoredId: restored });
    expect(getBackupDrafts("u1", null).map((b) => [b.recipe.title, b.createId])).toEqual([["Soup with rice", undefined], ["Cake", "try-2"]]);
  });

  it("drops every draft of a saved recipe once it is saved, restored or not, and no other", () => {
    backupRecipe("u1", { recipeId: "r1", recipe: titled("Soup") });
    backupRecipe("u1", { recipeId: "r2", recipe: titled("Cake") });
    backupRecipe("u1", { recipeId: null, recipe: titled("Bread") });
    forgetSavedDraft("u1", { recipeId: "r1" });
    expect(getBackupDrafts("u1", "r1")).toEqual([]);
    expect(getBackupDrafts("u1", "r2").map((b) => b.recipe.title)).toEqual(["Cake"]);
    expect(getBackupDrafts("u1", null).map((b) => b.recipe.title)).toEqual(["Bread"]);
  });

  it("keeps the backups of each account apart", () => {
    backupRecipe("u1", { recipeId: null, recipe: titled("Soup") });
    expect(getBackupDrafts("u2", null)).toEqual([]);
    const [stored] = getBackupDrafts("u1", null);
    expect(recoverRecipe("u2", stored.id)).toBeUndefined();
  });

  it("forgets every account's backups", () => {
    backupRecipe("u1", { recipeId: null, recipe: titled("Soup") });
    backupRecipe("u2", { recipeId: "r1", recipe: titled("Cake") });
    localStorage.setItem("risu.language", "de");
    clearRecipeBackups();
    expect(Object.keys(localStorage)).toEqual(["risu.language"]);
  });

  it("treats corrupt JSON as no backups", () => {
    localStorage.setItem("risu.recipeBackups:u1", "{not json");
    expect(getBackupDrafts("u1", null)).toEqual([]);
    expect(recoverRecipe("u1", "a")).toBeUndefined();
  });

  it("ignores stored data of the wrong shape", () => {
    localStorage.setItem("risu.recipeBackups:u1", JSON.stringify({ a: 1 }));
    expect(getBackupDrafts("u1", null)).toEqual([]);
    localStorage.setItem("risu.recipeBackups:u1", JSON.stringify([null, { id: "a" }, backup("b", "Ok", 1)]));
    expect(getBackupDrafts("u1", null).map((b) => b.id)).toEqual(["b"]);
  });

  it("starts over from corrupt storage when backing up", () => {
    localStorage.setItem("risu.recipeBackups:u1", "garbage");
    backupRecipe("u1", { recipeId: null, recipe: titled("Soup") });
    expect(getBackupDrafts("u1", null).map((b) => b.recipe.title)).toEqual(["Soup"]);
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
