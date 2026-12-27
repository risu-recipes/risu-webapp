import type { FormEvent } from "react";
import type { RecipeDraft } from "@/models/recipe";
import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { getDefaultRecipe } from "@/models/recipe";
import { renderHookWithProviders } from "@/test/renderWithProviders";
import { backupRecipe, getBackupDrafts } from "@/utils/recipeUtils/recipeBackups";
import { noPictures, useRecipeEditor } from "./useRecipeEditor";

// Real hook and steps; only API, compression and toast are faked
const mocks = vi.hoisted(() => ({
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  getRecipe: vi.fn(),
  putCover: vi.fn(),
  deleteCover: vi.fn(),
  putCoverPosition: vi.fn(),
  putStepPicture: vi.fn(),
  deleteStepPicture: vi.fn(),
  compressRecipePhoto: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  user: { id: "u1" } as { id: string } | null,
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("@/api/recipes", () => ({ createRecipe: mocks.createRecipe, updateRecipe: mocks.updateRecipe, getRecipe: mocks.getRecipe }));
vi.mock("@/api/images", () => ({ putCover: mocks.putCover, deleteCover: mocks.deleteCover, putCoverPosition: mocks.putCoverPosition, putStepPicture: mocks.putStepPicture, deleteStepPicture: mocks.deleteStepPicture }));
vi.mock("@/utils/photos/compressImage", () => ({ compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const submitEvent = { preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>;
const filled = (patch: Partial<RecipeDraft> = {}): RecipeDraft => {
  const recipe = getDefaultRecipe();
  recipe.title = "Curry";
  recipe.ingredientCategories[0].ingredients[0].name = "Rice";
  return { ...recipe, ...patch };
};

function renderEditor(initialRecipe: RecipeDraft, recipeId?: string) {
  const view = renderHookWithProviders(() => useRecipeEditor({ recipeId, initialRecipe, savedPictures: noPictures, baseUpdatedAt: recipeId ? "2026-01-01T00:00:00.000Z" : undefined }), {
    route: recipeId ? `/edit/${recipeId}` : "/add-recipe",
    otherRoutes: { "/": "Home", "/recipe/:id": "Recipe page" },
  });
  const save = () => act(async () => result().save(submitEvent));
  const result = () => view.result.current;
  return { ...view, editor: result, save };
}

const pickPhoto = (editor: ReturnType<typeof renderEditor>) => act(() => editor.editor().photo.pick(new File(["x"], "photo.png", { type: "image/png" })));

describe("useRecipeEditor saving", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.createRecipe.mockResolvedValue({ recipe: { id: "new1" }, isNew: true });
    mocks.updateRecipe.mockResolvedValue({ id: "r1" });
    mocks.compressRecipePhoto.mockResolvedValue(new Blob(["small"], { type: "image/webp" }));
    mocks.putCover.mockResolvedValue(undefined);
    window.URL.createObjectURL = vi.fn(() => "blob:preview");
    window.URL.revokeObjectURL = vi.fn();
  });

  it("saves which part of a new photo shows, after the photo", async () => {
    const editor = renderEditor(filled());
    await pickPhoto(editor);
    act(() => editor.editor().photo.adjust({ x: 50, y: 10 }));
    expect(editor.editor().isDirty).toBe(true);
    await editor.save();
    expect(mocks.putCoverPosition).toHaveBeenCalledWith("new1", { x: 50, y: 10 });
    expect(mocks.putCover.mock.invocationCallOrder[0]).toBeLessThan(mocks.putCoverPosition.mock.invocationCallOrder[0]!);
  });

  it("does not save a recipe the checks refuse, and lists what is wrong", async () => {
    const editor = renderEditor(filled({ title: "" }));
    await editor.save();
    expect(editor.editor().problems.map((problem) => problem.key)).toContain("titleRequired");
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    expect(editor.router.state.location.pathname).toBe("/add-recipe");
    act(() => editor.editor().update({ title: "Curry" }));
    expect(editor.editor().problems).toEqual([]);
  });

  it("saves a new recipe, uploads the picked photo and opens the recipe", async () => {
    const editor = renderEditor(filled());
    await pickPhoto(editor);
    await waitFor(() => expect(editor.editor().photo.photoChange).toBeDefined());
    await editor.save();
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Curry" }), expect.any(String));
    expect(mocks.putCover).toHaveBeenCalledWith("new1", expect.any(Blob));
    expect(mocks.toast.danger).not.toHaveBeenCalled();
    await waitFor(() => expect(editor.router.state.location.pathname).toBe("/recipe/new1"));
  });

  it("opens the saved recipe and tells that the photo failed when only the upload fails", async () => {
    mocks.putCover.mockRejectedValue(new Error("too big"));
    const editor = renderEditor(filled());
    await pickPhoto(editor);
    await waitFor(() => expect(editor.editor().photo.photoChange).toBeDefined());
    await editor.save();
    expect(mocks.createRecipe).toHaveBeenCalledTimes(1);
    expect(mocks.toast.danger).toHaveBeenCalledWith("The recipe was saved, but not all changes to its photos.");
    await waitFor(() => expect(editor.router.state.location.pathname).toBe("/recipe/new1"));
  });

  it("keeps the form and the picked photo when the save itself fails", async () => {
    mocks.createRecipe.mockRejectedValue(new ApiRequestError(500, "internal", "boom"));
    const editor = renderEditor(filled());
    await pickPhoto(editor);
    await waitFor(() => expect(editor.editor().photo.photoChange).toBeDefined());
    await editor.save();
    expect(mocks.toast.danger).toHaveBeenCalledWith("Could not save the recipe.");
    expect(mocks.putCover).not.toHaveBeenCalled();
    expect(editor.router.state.location.pathname).toBe("/add-recipe");
    expect(editor.editor().recipe.title).toBe("Curry");
    expect(editor.editor().photo.photoChange).toBeDefined();
    expect(editor.editor().isSaving).toBe(false);
  });

  it("goes back to the recipe it was opened from, so the page before that is one more step back", async () => {
    const editor = renderEditor(filled(), "r1");
    await act(() => editor.router.navigate("/?q=curry", { replace: true }));
    await act(() => editor.router.navigate("/recipe/r1"));
    await act(() => editor.router.navigate("/edit/r1", { state: { fromRecipe: true } }));
    await editor.save();
    await waitFor(() => expect(editor.router.state.location.pathname).toBe("/recipe/r1"));
    await act(() => editor.router.navigate(-1));
    expect(editor.router.state.location.search).toBe("?q=curry");
  });

  it("asks what to do when the recipe changed elsewhere, and saves over it on request", async () => {
    mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(409, "recipe_changed", "changed"));
    mocks.getRecipe.mockResolvedValue({ updatedAt: "2026-02-02T00:00:00.000Z" });
    const editor = renderEditor(filled(), "r1");
    await editor.save();
    expect(mocks.updateRecipe).toHaveBeenLastCalledWith("r1", expect.anything(), "2026-01-01T00:00:00.000Z");
    expect(editor.editor().conflict.isOpen).toBe(true);
    expect(mocks.toast.danger).not.toHaveBeenCalled();
    await act(() => editor.editor().conflict.overwrite());
    expect(mocks.updateRecipe).toHaveBeenLastCalledWith("r1", expect.anything(), "2026-02-02T00:00:00.000Z");
    await waitFor(() => expect(editor.router.state.location.pathname).toBe("/recipe/r1"));
  });

  it("saves a restored draft over the version it was started from, so a newer one is asked about first", async () => {
    mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(409, "recipe_changed", "changed"));
    const editor = renderEditor(filled(), "r1");
    act(() => editor.editor().restoreDraft(filled({ description: "Typed on the phone" }), { id: "b1", baseUpdatedAt: "2025-12-12T00:00:00.000Z" }));
    expect(editor.editor().baseUpdatedAt).toBe("2025-12-12T00:00:00.000Z");
    await editor.save();
    expect(mocks.updateRecipe).toHaveBeenCalledExactlyOnceWith("r1", expect.objectContaining({ description: "Typed on the phone" }), "2025-12-12T00:00:00.000Z");
    expect(editor.editor().conflict.isOpen).toBe(true);
    expect(editor.router.state.location.pathname).toBe("/edit/r1");
  });

  it("keeps the version the editor loaded for a restored draft that names none", async () => {
    const editor = renderEditor(filled(), "r1");
    act(() => editor.editor().restoreDraft(filled({ description: "Typed on the phone" }), { id: "b1" }));
    await editor.save();
    expect(mocks.updateRecipe).toHaveBeenCalledExactlyOnceWith("r1", expect.anything(), "2026-01-01T00:00:00.000Z");
  });

  describe("trying again after the answer got lost", () => {
    const first = { id: "first", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
    const lostAnswer = new ApiRequestError(0, "network", "gone");

    it("sends the same id, saves what was typed since over the first try, and brings the photo", async () => {
      mocks.createRecipe.mockRejectedValueOnce(lostAnswer).mockResolvedValueOnce({ recipe: first, isNew: false });
      const editor = renderEditor(filled());
      await pickPhoto(editor);
      await waitFor(() => expect(editor.editor().photo.photoChange).toBeDefined());
      await editor.save();
      act(() => editor.editor().update({ title: "Green curry" }));
      await editor.save();
      const [[, firstId], [, secondId]] = mocks.createRecipe.mock.calls;
      expect(secondId).toBe(firstId);
      expect(mocks.updateRecipe).toHaveBeenCalledWith("first", expect.objectContaining({ title: "Green curry" }), first.createdAt);
      expect(mocks.putCover).toHaveBeenCalledWith("first", expect.any(Blob));
      await waitFor(() => expect(editor.router.state.location.pathname).toBe("/recipe/first"));
    });

    it("uses the id of a restored draft, so a try from before the app was closed counts too", async () => {
      const editor = renderEditor(filled());
      act(() => editor.editor().restoreDraft(filled({ title: "Stew" }), { id: "b1", createId: "before" }));
      await editor.save();
      expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Stew" }), "before");
    });

    it("takes a new id for a restored draft without one, so it does not go over what the first try stored", async () => {
      mocks.createRecipe.mockRejectedValueOnce(lostAnswer);
      const editor = renderEditor(filled());
      await editor.save();
      act(() => editor.editor().restoreDraft(filled({ title: "Stew" }), { id: "b1" }));
      await editor.save();
      const [[, firstId], [, secondId]] = mocks.createRecipe.mock.calls;
      expect(secondId).toEqual(expect.any(String));
      expect(secondId).not.toBe(firstId);
    });

    it("asks when the first try was changed elsewhere meanwhile, and saves over it on request", async () => {
      mocks.createRecipe.mockResolvedValue({ recipe: { ...first, updatedAt: "2026-02-02T00:00:00.000Z" }, isNew: false });
      mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(409, "recipe_changed", "changed"));
      mocks.getRecipe.mockResolvedValue({ updatedAt: "2026-02-02T00:00:00.000Z" });
      const editor = renderEditor(filled());
      await editor.save();
      expect(editor.editor().conflict.isOpen).toBe(true);
      expect(editor.router.state.location.pathname).toBe("/add-recipe");
      await act(() => editor.editor().conflict.overwrite());
      expect(mocks.updateRecipe).toHaveBeenLastCalledWith("first", expect.anything(), "2026-02-02T00:00:00.000Z");
      await waitFor(() => expect(editor.router.state.location.pathname).toBe("/recipe/first"));
    });

    it("lets go of the id once saved: another draft of the same tries becomes a recipe of its own", async () => {
      backupRecipe("u1", { recipeId: null, createId: "before", recipe: filled() });
      const editor = renderEditor(filled());
      act(() => editor.editor().restoreDraft(filled({ title: "Stew" }), { id: "gone", createId: "before" }));
      await editor.save();
      expect(getBackupDrafts("u1", null)).toMatchObject([{ recipe: { title: "Curry" } }]);
      expect(getBackupDrafts("u1", null)[0].createId).toBeUndefined();
    });
  });

  describe("the backups of a draft that was saved", () => {
    it("drops the backup a new recipe was restored from, so it is not offered as unsaved work again", async () => {
      const restored = backupRecipe("u1", { recipeId: null, createId: "before", recipe: filled({ title: "Stew" }) });
      backupRecipe("u1", { recipeId: null, createId: "other", recipe: filled({ title: "Cake" }) });
      const editor = renderEditor(filled());
      act(() => editor.editor().restoreDraft(filled({ title: "Stew" }), { id: restored, createId: "before" }));
      await editor.save();
      expect(getBackupDrafts("u1", null).map((backup) => backup.recipe.title)).toEqual(["Cake"]);
    });

    it("keeps a backup that another one replaced in the form, as it was never saved", async () => {
      const first = backupRecipe("u1", { recipeId: null, recipe: filled({ title: "Pancakes" }) });
      const second = backupRecipe("u1", { recipeId: null, recipe: filled({ title: "Stew" }) });
      const editor = renderEditor(filled());
      act(() => editor.editor().restoreDraft(filled({ title: "Pancakes" }), { id: first }));
      act(() => editor.editor().restoreDraft(filled({ title: "Stew" }), { id: second }));
      await editor.save();
      expect(getBackupDrafts("u1", null).map((backup) => backup.recipe.title)).toEqual(["Pancakes"]);
    });

    it("drops the backup of a saved recipe, restored or left alone", async () => {
      const restored = backupRecipe("u1", { recipeId: "r1", baseUpdatedAt: "2026-01-01T00:00:00.000Z", recipe: filled({ description: "Old" }) });
      backupRecipe("u1", { recipeId: "r2", recipe: filled({ title: "Cake" }) });
      const first = renderEditor(filled(), "r1");
      act(() => first.editor().restoreDraft(filled({ description: "Old" }), { id: restored, baseUpdatedAt: "2026-01-01T00:00:00.000Z" }));
      await first.save();
      expect(getBackupDrafts("u1", "r1")).toEqual([]);
      first.unmount();

      backupRecipe("u1", { recipeId: "r1", recipe: filled({ description: "Old" }) });
      const second = renderEditor(filled(), "r1");
      act(() => second.editor().update({ description: "New" }));
      await second.save();
      expect(getBackupDrafts("u1", "r1")).toEqual([]);
      expect(getBackupDrafts("u1", "r2")).toHaveLength(1);
    });

    it("keeps the backups while the save was refused", async () => {
      mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(409, "recipe_changed", "changed"));
      const restored = backupRecipe("u1", { recipeId: "r1", recipe: filled({ description: "Old" }) });
      const editor = renderEditor(filled(), "r1");
      act(() => editor.editor().restoreDraft(filled({ description: "Old" }), { id: restored, baseUpdatedAt: "2025-12-12T00:00:00.000Z" }));
      await editor.save();
      expect(getBackupDrafts("u1", "r1")).toHaveLength(1);
    });
  });

  it("gives the form back when saving over a newer version stops at a problem in the draft", async () => {
    mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(409, "recipe_changed", "changed"));
    mocks.getRecipe.mockResolvedValue({ updatedAt: "2026-02-02T00:00:00.000Z" });
    const editor = renderEditor(filled(), "r1");
    await editor.save();
    act(() => editor.editor().update({ title: "" }));
    await act(() => editor.editor().conflict.overwrite());
    expect(mocks.updateRecipe).toHaveBeenCalledTimes(1);
    expect(editor.editor().isSaving).toBe(false);
  });
});

describe("useRecipeEditor JSON view history", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("gives the JSON view its own history entry on the same route, and back closes it with the form kept", async () => {
    const editor = renderEditor(filled());
    act(() => editor.editor().update({ title: "Changed" }));
    act(() => editor.editor().showJson());
    expect(editor.editor().json).not.toBeNull();
    expect(editor.router.state.location.pathname).toBe("/add-recipe");
    expect(editor.router.state.historyAction).toBe("PUSH");
    await act(() => editor.router.navigate(-1));
    await waitFor(() => expect(editor.editor().json).toBeNull());
    expect(editor.editor().recipe.title).toBe("Changed");
    expect(editor.router.state.location.pathname).toBe("/add-recipe");
    expect(editor.editor().leaveGuard.isAsking).toBe(false);
  });

  it("the back arrow and Cancel go back through the history and drop the JSON edits", async () => {
    const editor = renderEditor(filled());
    act(() => editor.editor().showJson());
    act(() => editor.editor().changeJson("{}"));
    expect(editor.editor().isDirty).toBe(true);
    act(() => editor.editor().hideJson());
    await waitFor(() => expect(editor.editor().json).toBeNull());
    expect(editor.editor().isDirty).toBe(false);
    expect(editor.editor().isJsonEntry).toBe(false);
  });

  it("preview applies the JSON and pops the entry, so a later back does not reopen the view", async () => {
    const editor = renderEditor(filled());
    act(() => editor.editor().showJson());
    act(() => editor.editor().changeJson(JSON.stringify({ title: "From JSON" })));
    act(() => editor.editor().previewJson());
    await waitFor(() => expect(editor.editor().isJsonEntry).toBe(false));
    expect(editor.editor().json).toBeNull();
    expect(editor.editor().recipe.title).toBe("From JSON");
    // Nothing before the form: a back now would leave the editor, and the entry that was popped is only ahead
    expect(editor.router.state.location.state).toBeNull();
  });
});
