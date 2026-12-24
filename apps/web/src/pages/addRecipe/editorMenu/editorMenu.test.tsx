import type { RecipeDraft } from "../../../models/recipe";
import type { BackupRecipe } from "../../../utils/recipeUtils/recoverRecipeUtil";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { EditorMenu } from "./editorMenu";

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

const KEY = "RecentRecipe:u1";
const draft = (patch: Partial<RecipeDraft>): RecipeDraft => ({ ...getDefaultRecipe(), ...patch });
const stored = (): BackupRecipe[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");
const store = (backups: BackupRecipe[]) => localStorage.setItem(KEY, JSON.stringify(backups));

let unsaved = true;

const editor = (recipe: RecipeDraft, setRecipe = vi.fn(), recipeId?: string, isHidden = false, onImport = vi.fn()) => (
  <EditorMenu recipe={recipe} recipeId={recipeId} hasUnsavedChanges={() => unsaved} setRecipe={setRecipe} isHidden={isHidden} onImport={onImport} />
);

/** Opens the menu; its "Restore recipe" entry is there only while a backup would change the form */
const openMenu = async () => {
  await userEvent.click(screen.getByRole("button", { name: "More" }));
  return screen.findByRole("dialog");
};
const restoreEntry = () => screen.queryByRole("option", { name: "Restore recipe" });

describe("editor menu", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    unsaved = true;
  });

  it("backs up a recipe with a title when the editor goes away", () => {
    const { unmount } = render(editor(draft({ title: "Pancakes" })));
    unmount();
    expect(stored().map((backup) => backup.recipe.title)).toEqual(["Pancakes"]);
  });

  it("does not back up a draft without unsaved changes, such as one just saved", () => {
    unsaved = false;
    const { unmount } = render(editor(draft({ title: "Pancakes" })));
    unmount();
    expect(stored()).toEqual([]);
  });

  it("keeps the backup of a saved recipe apart, and offers it only in that recipe's editor", async () => {
    const { unmount } = render(editor(draft({ title: "Pancakes" }), vi.fn(), "r1"));
    unmount();
    expect(stored().map((backup) => backup.recipeId)).toEqual(["r1"]);
    const other = render(editor(draft({ title: "Soup" }), vi.fn(), "r2"));
    await openMenu();
    expect(restoreEntry()).toBeNull();
    other.unmount();
    render(editor(draft({ title: "Pancakes", description: "Other" }), vi.fn(), "r1"));
    await openMenu();
    await userEvent.click(restoreEntry()!);
    expect(await screen.findByText("Recipes are automatically backed up when you close the page without saving.")).toBeTruthy();
  });

  it("backs up a recipe without a title too, and says so in the list", async () => {
    const { unmount } = render(editor(draft({ title: "", description: "Fluffy" })));
    unmount();
    render(editor(draft({ title: "" })));
    await openMenu();
    await userEvent.click(restoreEntry()!);
    await userEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    expect(within(await screen.findByRole("listbox")).getByRole("option").textContent).toMatch(/^No title - /);
  });

  const hide = (state: DocumentVisibilityState) => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    visibility.mockRestore();
  };

  it("backs up when another app covers the page, one backup however often and under whatever title", () => {
    const { rerender } = render(editor(draft({ title: "Pan" })));
    hide("visible");
    expect(stored()).toEqual([]);
    hide("hidden");
    rerender(editor(draft({ title: "Pancakes" })));
    hide("hidden");
    expect(stored().map((backup) => backup.recipe.title)).toEqual(["Pancakes"]);
  });

  it("drops that backup once the recipe is saved", () => {
    store([{ id: "other", recipeId: null, timestamp: 1, recipe: draft({ title: "Soup" }) }]);
    const { unmount } = render(editor(draft({ title: "Pancakes" })));
    hide("hidden");
    expect(stored()).toHaveLength(2);
    unsaved = false;
    unmount();
    expect(stored().map((backup) => backup.id)).toEqual(["other"]);
  });

  it("restores a backup of an earlier version without its blank rows", async () => {
    const flour = { id: "i1", name: "Flour", amount: 200, unit: "g" };
    const blank = { id: "i2", name: "", amount: 1, unit: "" };
    store([{ id: "old", recipeId: null, timestamp: Date.now(), recipe: draft({ title: "Bread", ingredientCategories: [{ name: "", ingredients: [flour, blank] }] }) }]);
    const setRecipe = vi.fn();
    render(editor(draft({ title: "" }), setRecipe));
    await openMenu();
    await userEvent.click(restoreEntry()!);
    await userEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    await userEvent.click(within(await screen.findByRole("listbox")).getByRole("option"));
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect((setRecipe.mock.lastCall![0] as RecipeDraft).ingredientCategories).toEqual([{ name: "", ingredients: [flour] }]);
  });

  it("backs up the latest state when the page closes, not the first one", () => {
    const { rerender } = render(editor(draft({ title: "Pan" })));
    rerender(editor(draft({ title: "Pancakes", description: "Fluffy" })));
    act(() => {
      window.dispatchEvent(new Event("beforeunload"));
    });
    expect(stored().map((backup) => [backup.recipe.title, backup.recipe.description])).toEqual([["Pancakes", "Fluffy"]]);
  });

  it("lists the backups newest first and merges the chosen one into the form", async () => {
    const now = Date.now();
    store([
      { id: "old", recipeId: null, timestamp: now - 3 * 86_400_000, recipe: draft({ title: "Soup", description: "Old soup" }) },
      { id: "new", recipeId: null, timestamp: now - 60_000, recipe: draft({ title: "Curry", description: "Hot" }) },
    ]);
    const setRecipe = vi.fn();
    render(editor(draft({ title: "", language: "de" }), setRecipe));

    await openMenu();
    await userEvent.click(restoreEntry()!);
    await userEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Curry - 1 min", "Soup - 3 days"]);

    await userEvent.click(options[1]);
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(setRecipe).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: "Soup", description: "Old soup", language: "de" }));
  });

  it("offers only the import without backups", async () => {
    const onImport = vi.fn();
    render(editor(draft({ title: "" }), vi.fn(), undefined, false, onImport));
    await openMenu();
    expect(restoreEntry()).toBeNull();
    await userEvent.click(screen.getByRole("option", { name: "Import recipe" }));
    expect(onImport).toHaveBeenCalledTimes(1);
  });

  it("does not offer a backup that would change nothing, and stops offering it once it is restored", async () => {
    const recipe = draft({ title: "Soup", description: "Hot" });
    store([{ id: "same", recipeId: null, timestamp: Date.now(), recipe }]);
    const { rerender } = render(editor(draft({ title: "Soup", description: "Cold" })));
    await openMenu();
    expect(restoreEntry()).not.toBeNull();
    rerender(editor(recipe));
    expect(restoreEntry()).toBeNull();
  });

  it("has no button in the JSON view, where the draft is still backed up", () => {
    const { container, unmount } = render(editor(draft({ title: "Soup" }), vi.fn(), undefined, true));
    expect(container.textContent).toBe("");
    unmount();
    expect(stored()).toHaveLength(1);
  });
});
