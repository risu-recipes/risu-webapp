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

const editor = (recipe: RecipeDraft, setRecipe = vi.fn(), onOpenChange = vi.fn(), isOpen = false, recipeId?: string) => (
  <RestoreRecipe recipe={recipe} recipeId={recipeId} hasUnsavedChanges={() => unsaved} setRecipe={setRecipe} isOpen={isOpen} onOpenChange={onOpenChange} />
);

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
    const { unmount } = render(editor(draft({ title: "Pancakes" }), vi.fn(), vi.fn(), false, "r1"));
    unmount();
    expect(stored().map((backup) => backup.recipeId)).toEqual(["r1"]);
    const other = render(editor(draft({ title: "Soup" }), vi.fn(), vi.fn(), true, "r2"));
    expect(other.container.textContent).toBe("");
    other.unmount();
    render(editor(draft({ title: "Pancakes" }), vi.fn(), vi.fn(), true, "r1"));
    expect(await screen.findByText("Restore recipe")).toBeTruthy();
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
    const onOpenChange = vi.fn();
    render(editor(draft({ title: "", language: "de" }), setRecipe, onOpenChange, true));

    fireEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    const options = within(await screen.findByRole("listbox")).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Curry - 1 min", "Soup - 3 days"]);

    fireEvent.click(options[1]);
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(setRecipe).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: "Soup", description: "Old soup", language: "de" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows nothing without backups", () => {
    const { container } = render(editor(draft({ title: "" }), vi.fn(), vi.fn(), true));
    expect(container.textContent).toBe("");
    expect(screen.queryByText("Restore recipe")).toBeNull();
  });
});
