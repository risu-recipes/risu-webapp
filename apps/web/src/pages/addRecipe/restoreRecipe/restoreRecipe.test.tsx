import type { RecipeDraft } from "../../../models/recipe";
import type { BackupRecipe } from "../../../utils/recipeUtils/recoverRecipeUtil";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultRecipe } from "../../../models/recipe";
import { RestoreRecipe } from "./restoreRecipe";

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

const KEY = "RecentRecipe:u1";
const draft = (patch: Partial<RecipeDraft>): RecipeDraft => ({ ...getDefaultRecipe(), ...patch });
const stored = (): BackupRecipe[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");
const store = (backups: BackupRecipe[]) => localStorage.setItem(KEY, JSON.stringify(backups));

let unsaved = true;

const editor = (recipe: RecipeDraft, setRecipe = vi.fn(), recipeId?: string, isDisabled = false) => (
  <RestoreRecipe recipe={recipe} recipeId={recipeId} hasUnsavedChanges={() => unsaved} setRecipe={setRecipe} isDisabled={isDisabled} />
);

const restoreButton = () => screen.queryByRole("button", { name: "Restore recipe" });

describe("restoreRecipe", () => {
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
    expect(restoreButton()).toBeNull();
    other.unmount();
    render(editor(draft({ title: "Pancakes", description: "Other" }), vi.fn(), "r1"));
    fireEvent.click(restoreButton()!);
    expect(await screen.findByText("Recipes are automatically backed up when you close the page without saving.")).toBeTruthy();
  });

  it("does not back up a recipe without a title", () => {
    const { unmount } = render(editor(draft({ title: "" })));
    unmount();
    expect(stored()).toEqual([]);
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

    fireEvent.click(restoreButton()!);
    fireEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Curry - 1 min", "Soup - 3 days"]);

    fireEvent.click(options[1]);
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(setRecipe).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: "Soup", description: "Old soup", language: "de" }));
  });

  it("shows no button without backups", () => {
    const { container } = render(editor(draft({ title: "" })));
    expect(container.textContent).toBe("");
    expect(restoreButton()).toBeNull();
  });

  it("does not offer a backup that would change nothing, and stops offering it once it is restored", () => {
    const recipe = draft({ title: "Soup", description: "Hot" });
    store([{ id: "same", recipeId: null, timestamp: Date.now(), recipe }]);
    const { rerender } = render(editor(draft({ title: "Soup", description: "Cold" })));
    expect(restoreButton()).not.toBeNull();
    rerender(editor(recipe));
    expect(restoreButton()).toBeNull();
  });

  it("disables the button in the JSON view", () => {
    store([{ id: "a", recipeId: null, timestamp: Date.now(), recipe: draft({ title: "Soup" }) }]);
    render(editor(draft({ title: "" }), vi.fn(), undefined, true));
    expect(restoreButton()?.hasAttribute("disabled")).toBe(true);
  });
});
