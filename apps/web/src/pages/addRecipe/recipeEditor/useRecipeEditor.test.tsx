import type { FormEvent } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { act, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "../../../api/client";
import { getDefaultRecipe } from "../../../models/recipe";
import { renderHookWithProviders } from "../../../test/renderWithProviders";
import { noPictures, useRecipeEditor } from "./useRecipeEditor";

// The real editor hook with its real photo, validation and save steps; only the API, the image compression and the toast are faked
const mocks = vi.hoisted(() => ({
  createRecipe: vi.fn(),
  updateRecipe: vi.fn(),
  getRecipe: vi.fn(),
  putCover: vi.fn(),
  deleteCover: vi.fn(),
  putStepPicture: vi.fn(),
  deleteStepPicture: vi.fn(),
  compressRecipePhoto: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
  user: { id: "u1" } as { id: string } | null,
}));

vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("../../../hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("../../../api/recipes", () => ({ createRecipe: mocks.createRecipe, updateRecipe: mocks.updateRecipe, getRecipe: mocks.getRecipe }));
vi.mock("../../../api/images", () => ({ putCover: mocks.putCover, deleteCover: mocks.deleteCover, putStepPicture: mocks.putStepPicture, deleteStepPicture: mocks.deleteStepPicture }));
vi.mock("../../../utils/imageUtils/compressImage", () => ({ compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const submitEvent = { preventDefault: vi.fn() } as unknown as FormEvent<HTMLFormElement>;
const filled = (patch: Partial<RecipeDraft> = {}): RecipeDraft => {
  const recipe = getDefaultRecipe();
  recipe.title = "Curry";
  recipe.ingredientCategories[0].ingredients[0].name = "Rice";
  return { ...recipe, ...patch };
};

function renderEditor(initialRecipe: RecipeDraft, recipeId?: string) {
  const view = renderHookWithProviders(() => useRecipeEditor({ recipeId, initialRecipe, saved: noPictures, baseUpdatedAt: recipeId ? "2026-01-01T00:00:00.000Z" : undefined }), {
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
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.user = { id: "u1" };
    mocks.createRecipe.mockResolvedValue({ id: "new1" });
    mocks.updateRecipe.mockResolvedValue({ id: "r1" });
    mocks.compressRecipePhoto.mockResolvedValue(new Blob(["small"], { type: "image/webp" }));
    mocks.putCover.mockResolvedValue(undefined);
    window.URL.createObjectURL = vi.fn(() => "blob:preview");
    window.URL.revokeObjectURL = vi.fn();
  });

  it("does not save a recipe the checks refuse, and lists what is wrong", async () => {
    const editor = renderEditor(filled({ title: "" }));
    await editor.save();
    expect(editor.editor().problems.map((problem) => problem.key)).toContain("titleRequired");
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    expect(editor.router.state.location.pathname).toBe("/add-recipe");
    // Typing clears the list so it does not stay behind a fixed field
    act(() => editor.editor().update({ title: "Curry" }));
    expect(editor.editor().problems).toEqual([]);
  });

  it("saves a new recipe, uploads the picked photo and opens the recipe", async () => {
    const editor = renderEditor(filled());
    await pickPhoto(editor);
    await waitFor(() => expect(editor.editor().photo.photoChange).toBeDefined());
    await editor.save();
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Curry" }));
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
    expect(mocks.toast.danger).toHaveBeenCalledWith("The recipe was saved, but its photo could not be uploaded.");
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

  it("does not save without a signed-in user", async () => {
    mocks.user = null;
    const editor = renderEditor(filled());
    await editor.save();
    expect(mocks.toast.danger).toHaveBeenCalledWith("You must be logged in to save a recipe.");
    expect(mocks.createRecipe).not.toHaveBeenCalled();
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
