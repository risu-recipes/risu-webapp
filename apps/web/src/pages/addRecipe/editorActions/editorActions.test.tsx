import type { RecipeDraft } from "@/models/recipe";
import type { BackupRecipe } from "@/utils/recipeUtils/recipeBackups";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDefaultRecipe } from "@/models/recipe";
import { EditorActions } from "./editorActions";

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

const KEY = "risu.recipeBackups:u1";
const draft = (patch: Partial<RecipeDraft>): RecipeDraft => ({ ...getDefaultRecipe(), ...patch });
const stored = (): BackupRecipe[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");
const store = (backups: BackupRecipe[]) => localStorage.setItem(KEY, JSON.stringify(backups));

let unsaved = true;

const editor = (recipe: RecipeDraft, onRestore = vi.fn(), recipeId?: string, isHidden = false, onImport = vi.fn(), baseUpdatedAt?: string) => (
  <EditorActions recipe={recipe} recipeId={recipeId} createId="try-1" baseUpdatedAt={baseUpdatedAt} hasUnsavedChanges={() => unsaved} onRestore={onRestore} isHidden={isHidden} onImport={onImport} />
);

/** There only while a backup would change the form */
const restoreButton = () => screen.queryByRole("button", { name: "Restore recipe" });

describe("editor actions", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    unsaved = true;
  });

  it("backs up a recipe with a title when the editor goes away", () => {
    const { unmount } = render(editor(draft({ title: "Pancakes" })));
    unmount();
    expect(stored()).toMatchObject([{ recipe: { title: "Pancakes" }, createId: "try-1" }]);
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
    await userEvent.click(restoreButton()!);
    expect(await screen.findByText("Recipes are automatically backed up when you close the page without saving.")).toBeTruthy();
  });

  it("backs up a recipe without a title too, and says so in the list", async () => {
    const { unmount } = render(editor(draft({ title: "", description: "Fluffy" })));
    unmount();
    render(editor(draft({ title: "" })));
    await userEvent.click(restoreButton()!);
    await userEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    expect((await within(await screen.findByRole("listbox")).findByRole("option")).textContent).toMatch(/^No title - /);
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
      { id: "old", recipeId: null, timestamp: now - 3 * 86_400_000, createId: "earlier", recipe: draft({ title: "Soup", description: "Old soup" }) },
      { id: "new", recipeId: null, timestamp: now - 60_000, recipe: draft({ title: "Curry", description: "Hot" }) },
    ]);
    const onRestore = vi.fn();
    render(editor(draft({ title: "", language: "de" }), onRestore));

    await userEvent.click(restoreButton()!);
    await userEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    const options = await within(await screen.findByRole("listbox")).findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Curry - 1 minute ago", "Soup - 3 days ago"]);

    await userEvent.click(options[1]);
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(onRestore).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ title: "Soup", description: "Old soup", language: "de" }), { id: "old", createId: "earlier" });
  });

  it("keeps the version of the saved recipe a draft was started from, and hands it on with the restored draft", async () => {
    const started = "2026-01-01T00:00:00.000Z";
    const { unmount } = render(editor(draft({ title: "Pancakes", description: "Fluffy" }), vi.fn(), "r1", false, vi.fn(), started));
    unmount();
    expect(stored()).toMatchObject([{ recipeId: "r1", baseUpdatedAt: started }]);
    // The editor of the same recipe, opened again after it was saved elsewhere
    const onRestore = vi.fn();
    render(editor(draft({ title: "Pancakes" }), onRestore, "r1", false, vi.fn(), "2026-02-02T00:00:00.000Z"));
    await userEvent.click(restoreButton()!);
    await userEvent.click(screen.getAllByRole("button", { name: /Select a recipe to restore/ })[0]);
    await userEvent.click(await within(await screen.findByRole("listbox")).findByRole("option"));
    await userEvent.click(screen.getByRole("button", { name: "Restore" }));
    expect(onRestore).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ description: "Fluffy" }), { id: stored()[0].id, createId: "try-1", baseUpdatedAt: started });
  });

  it("offers only the import without backups", async () => {
    const onImport = vi.fn();
    render(editor(draft({ title: "" }), vi.fn(), undefined, false, onImport));
    expect(restoreButton()).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Import recipe" }));
    expect(onImport).toHaveBeenCalledTimes(1);
  });

  it("does not offer a backup that would change nothing, and stops offering it once it is restored", async () => {
    const recipe = draft({ title: "Soup", description: "Hot" });
    store([{ id: "same", recipeId: null, timestamp: Date.now(), recipe }]);
    const { rerender } = render(editor(draft({ title: "Soup", description: "Cold" })));
    expect(restoreButton()).not.toBeNull();
    rerender(editor(recipe));
    expect(restoreButton()).toBeNull();
  });

  it("has no button in the JSON view, where the draft is still backed up", () => {
    const { container, unmount } = render(editor(draft({ title: "Soup" }), vi.fn(), undefined, true));
    expect(container.textContent).toBe("");
    unmount();
    expect(stored()).toHaveLength(1);
  });
});
