import type { RecipeDraft } from "../../models/recipe";
import type {
  BackupRecipe,
} from "./recoverRecipeUtil";
import { afterEach, describe, expect, it } from "vitest";
import { getDefaultRecipe } from "../../models/recipe";
import {
  backupRecipe,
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
const backup = (id: string, title: string, timestamp: number): BackupRecipe => ({
  id,
  recipe: titled(title),
  timestamp,
});

describe("upsertBackup", () => {
  it("appends a new backup", () => {
    const result = upsertBackup([backup("a", "Soup", 1)], titled("Cake"), "b", 2);
    expect(result.map((b) => b.id)).toEqual(["a", "b"]);
    expect(result[1]).toMatchObject({ id: "b", timestamp: 2 });
  });

  it("replaces the backup with the same title", () => {
    const result = upsertBackup(
      [backup("a", "Soup", 1), backup("b", "Cake", 2)],
      titled("Soup"),
      "c",
      3
    );
    expect(result.map((b) => b.id)).toEqual(["b", "c"]);
  });

  it("keeps only the last 5, dropping the oldest", () => {
    const full = ["a", "b", "c", "d", "e"].map((id, i) => backup(id, `T${id}`, i));
    const result = upsertBackup(full, titled("New"), "f", 10);
    expect(result.map((b) => b.id)).toEqual(["b", "c", "d", "e", "f"]);
  });

  it("does not change the given list", () => {
    const list = [backup("a", "Soup", 1)];
    upsertBackup(list, titled("Soup"), "b", 2);
    expect(list.map((b) => b.id)).toEqual(["a"]);
  });
});

describe("listBackups", () => {
  it("lists title and timestamp, newest first", () => {
    const result = listBackups([backup("a", "Old", 1), backup("b", "New", 5), backup("c", "Mid", 3)]);
    expect(result).toEqual([
      { id: "b", title: "New", timestamp: 5 },
      { id: "c", title: "Mid", timestamp: 3 },
      { id: "a", title: "Old", timestamp: 1 },
    ]);
  });

  it("is empty without backups", () => {
    expect(listBackups([])).toEqual([]);
  });
});

describe("formatBackupLabel", () => {
  it("shows the title and how long ago it was saved", () => {
    const now = 10 * 60 * 1000;
    expect(formatBackupLabel({ title: "Soup", timestamp: now - 5 * 60 * 1000 }, now)).toBe(
      "Soup - 5 mins"
    );
    expect(formatBackupLabel({ title: "Soup", timestamp: now - 60 * 1000 }, now)).toBe(
      "Soup - 1 min"
    );
  });
});

describe("backups in localStorage", () => {
  afterEach(() => localStorage.clear());

  it("stores a backup and finds it again by id", () => {
    backupRecipe(titled("Soup"));
    const [stored] = getBackupedRecipes();
    expect(stored.title).toBe("Soup");
    expect(recoverRecipe(stored.id)?.title).toBe("Soup");
    expect(recoverRecipe("unknown")).toBeUndefined();
  });

  it("treats corrupt JSON as no backups", () => {
    localStorage.setItem("RecentRecipe", "{not json");
    expect(getBackupedRecipes()).toEqual([]);
    expect(recoverRecipe("a")).toBeUndefined();
  });

  it("ignores stored data of the wrong shape", () => {
    localStorage.setItem("RecentRecipe", JSON.stringify({ a: 1 }));
    expect(getBackupedRecipes()).toEqual([]);
    localStorage.setItem("RecentRecipe", JSON.stringify([null, { id: "a" }, backup("b", "Ok", 1)]));
    expect(getBackupedRecipes().map((b) => b.id)).toEqual(["b"]);
  });

  it("starts over from corrupt storage when backing up", () => {
    localStorage.setItem("RecentRecipe", "garbage");
    backupRecipe(titled("Soup"));
    expect(getBackupedRecipes().map((b) => b.title)).toEqual(["Soup"]);
  });
});
