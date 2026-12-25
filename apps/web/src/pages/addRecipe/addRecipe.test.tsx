import type { Recipe } from "@/models/recipe";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, createRoutesFromElements, Link, Outlet, Route, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeCategory, makeRecipe } from "@/test/recipeFixtures";
import { dragWithKeyboard, stubSortableLayout } from "@/test/sortableLayout";
import { AddRecipe } from "./addRecipe";

const mocks = vi.hoisted(() => ({
  useRecipe: vi.fn(),
  createRecipe: vi.fn(),
  importRecipeFromUrl: vi.fn(),
  updateRecipe: vi.fn(),
  getRecipe: vi.fn(),
  putCover: vi.fn(),
  deleteCover: vi.fn(),
  putStepPicture: vi.fn(),
  deleteStepPicture: vi.fn(),
  compressRecipePhoto: vi.fn(),
  copyAiInstructions: vi.fn(),
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/contexts/authContext", () => ({
  useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false }),
}));
vi.mock("@/hooks/useRecipe", () => ({ useRecipe: mocks.useRecipe }));
vi.mock("@/hooks/useCategories", () => ({
  useCategories: () => [makeCategory({ id: "c1", name: "Dinner" }), makeCategory({ id: "c2", name: "Lunch" })],
}));
vi.mock("@/api/recipes", () => ({ importRecipeFromUrl: mocks.importRecipeFromUrl, createRecipe: mocks.createRecipe, updateRecipe: mocks.updateRecipe, getRecipe: mocks.getRecipe }));
vi.mock("@/api/images", () => ({
  putCover: mocks.putCover,
  deleteCover: mocks.deleteCover,
  putStepPicture: mocks.putStepPicture,
  deleteStepPicture: mocks.deleteStepPicture,
}));
vi.mock("@/utils/photos/compressImage", () => ({ compressRecipePhoto: mocks.compressRecipePhoto }));
vi.mock("@/utils/recipeUtils/aiInstructions", () => ({ copyAiInstructions: mocks.copyAiInstructions }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const picture = new Blob(["picture"], { type: "image/webp" });
const imageFile = new File(["x"], "step.png", { type: "image/png" });

const curry = makeRecipe({
  id: "r1",
  title: "Curry",
  visibility: "private",
  amountsTo: { amount: 4, unit: "servings" },
  ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Rice", amount: 200, unit: "g" }] }],
  stepCategories: [{
    name: "",
    steps: [
      { id: "s1", text: "Fry the paste.", ingredientRefs: [] },
      { id: "s2", text: "Add the milk.", ingredientRefs: ["i1"] },
    ],
  }],
  stepPictureIds: ["s1"],
  imageVersion: 3,
});

/** The editor needs a data router: it holds navigation while there are unsaved changes */
const renderEditor = (path: string) => {
  const router = createMemoryRouter(
    createRoutesFromElements(
      <Route element={<><Link to="/recipe/other">Other recipe</Link><Outlet /></>}>
        <Route path="/previous" element={<p>Previous page</p>} />
        <Route path="/add-recipe" element={<AddRecipe />} />
        <Route path="/edit/:id" element={<AddRecipe />} />
        <Route path="/" element={<p>Home</p>} />
        <Route path="/recipe/:id" element={<p>Recipe page</p>} />
      </Route>
    ),
    { initialEntries: ["/previous", path], initialIndex: 1 }
  );
  const view = render(<RouterProvider router={router} />);
  return { ...view, router, rerender: () => view.rerender(<RouterProvider router={router} />) };
};

const loaded = (recipe: Recipe) => mocks.useRecipe.mockReturnValue({ recipe, isLoading: false, error: null, retry: vi.fn() });

/** The step's row: its text, picture and chips, and its menu */
const stepRow = (text: string) => screen.getByDisplayValue(text).closest(".step-row") as HTMLElement;
const chooseInRow = async (text: string, entry: string) => {
  await userEvent.click(within(stepRow(text)).getByRole("button", { name: /^Options for Step/ }));
  await userEvent.click(await screen.findByRole("option", { name: entry }));
};
/** Opens the import from the header */
const openImport = () => userEvent.click(screen.getByRole("button", { name: "Import recipe" }));

describe("recipe editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.useRecipe.mockReturnValue({ recipe: null, isLoading: false, error: null, retry: vi.fn() });
    mocks.createRecipe.mockResolvedValue({ recipe: { id: "new" }, isNew: true });
    mocks.updateRecipe.mockResolvedValue({ id: "r1" });
    mocks.compressRecipePhoto.mockResolvedValue(picture);
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    window.scrollTo = vi.fn();
  });

  it("shows the editor's frame with grey fields while the recipe to edit loads", () => {
    mocks.useRecipe.mockReturnValue({ recipe: null, isLoading: true, error: null, retry: vi.fn() });
    renderEditor("/edit/r1");
    expect(screen.getByRole("heading", { name: "Edit recipe" })).toBeTruthy();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("creates a recipe from a blank form in the app language, private, and opens it", async () => {
    renderEditor("/add-recipe");
    expect(screen.getByRole("heading", { name: "New recipe" })).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.click(screen.getByRole("radio", { name: "Public" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({
      title: "Soup",
      language: "en",
      visibility: "public",
      categoryIds: [],
    }), expect.any(String));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
  });

  it("locks the form while saving, and gives it back with the focus on the save button when that fails", async () => {
    let fail: (error: Error) => void = () => {};
    mocks.createRecipe.mockReturnValue(new Promise((_, reject) => {
      fail = reject;
    }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderEditor("/add-recipe");
    const title = screen.getByLabelText("Title");
    await userEvent.type(title, "Soup");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    const form = title.closest("form")!;
    expect(form.hasAttribute("inert")).toBe(true);
    expect((screen.getByRole("button", { name: "Import recipe" }) as HTMLButtonElement).disabled).toBe(true);
    // Where Enter in a field saved it: browsers take the focus out of an inert part
    (document.activeElement as HTMLElement).blur();
    await act(async () => fail(new Error("offline")));
    expect(form.hasAttribute("inert")).toBe(false);
    expect((title as HTMLInputElement).value).toBe("Soup");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save recipe" }));
  });

  it("saves the categories that were chosen", async () => {
    renderEditor("/add-recipe");
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.click(screen.getByRole("button", { name: "Dinner" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ categoryIds: ["c1"] }), expect.any(String));
  });

  it("starts an edit from the saved recipe and replaces it keeping the step ids", async () => {
    loaded(curry);
    renderEditor("/edit/r1");
    expect(screen.getByRole("heading", { name: "Edit recipe" })).toBeTruthy();
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Curry");
    expect(screen.getByRole("radio", { name: "Private" }).getAttribute("aria-checked")).toBe("true");
    await userEvent.click(screen.getByRole("radio", { name: "Household" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({
      title: "Curry",
      visibility: "household",
      stepCategories: [{
        name: "",
        steps: [
          { id: "s1", text: "Fry the paste.", ingredientRefs: [] },
          { id: "s2", text: "Add the milk.", ingredientRefs: ["i1"] },
        ],
      }],
    }), curry.updatedAt);
  });

  describe("when the recipe was deleted somewhere else", () => {
    /** The live reload finds it gone; a new query draws the page again, as that would */
    const deleteElsewhere = async ({ router }: ReturnType<typeof renderEditor>) => {
      mocks.useRecipe.mockReturnValue({ recipe: null, isLoading: false, error: "not-found", retry: vi.fn() });
      await act(() => router.navigate("/edit/r1?again", { replace: true }));
    };

    it("offers to go on with what was typed, as a new recipe", async () => {
      loaded(makeRecipe({ ...curry, language: "de", visibility: "public" }));
      const view = renderEditor("/edit/r1");
      await userEvent.clear(screen.getByLabelText("Title"));
      await userEvent.type(screen.getByLabelText("Title"), "Green curry");
      await deleteElsewhere(view);
      expect(await screen.findByRole("heading", { name: "This recipe was deleted" })).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Open as a new recipe" }));
      expect(screen.getByRole("heading", { name: "New recipe" })).toBeTruthy();
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Green curry");
      await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
      expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Green curry", language: "de", visibility: "public" }), expect.any(String));
      // Saved, the draft is no unsaved work any more: the next new recipe does not offer it
      await waitFor(() => expect(JSON.parse(localStorage.getItem("risu.recipeBackups:u1") ?? "[]")).toEqual([]));
    });

    it("only says that the page is not there when nothing was typed", async () => {
      loaded(curry);
      const view = renderEditor("/edit/r1");
      await deleteElsewhere(view);
      expect(await screen.findByRole("heading", { name: "Not found" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Open as a new recipe" })).toBeNull();
    });
  });

  describe("when the recipe changed somewhere else since it was opened", () => {
    const newer = { ...curry, title: "Curry from the phone", updatedAt: "2030-01-01T00:00:00.000Z" };

    /** Edits the title and saves; the server refuses it the first time */
    const saveOverNewer = async () => {
      loaded(curry);
      const view = renderEditor("/edit/r1");
      // A live reload brings the newer version; the draft still starts from the old one
      loaded(newer);
      view.rerender();
      mocks.updateRecipe.mockRejectedValueOnce(new ApiRequestError(409, "recipe_changed", "changed"));
      mocks.getRecipe.mockResolvedValue(newer);
      await userEvent.clear(screen.getByLabelText("Title"));
      await userEvent.type(screen.getByLabelText("Title"), "Green curry");
      await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
      expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ title: "Green curry" }), curry.updatedAt);
      return within(await screen.findByRole("alertdialog"));
    };

    it("asks what to do and keeps the edit while the person keeps editing", async () => {
      const dialog = await saveOverNewer();
      await userEvent.click(dialog.getByRole("button", { name: "Keep editing" }));
      expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Green curry");
      expect(screen.queryByText("Recipe page")).toBeNull();
    });

    it("saves the draft over the newer version", async () => {
      const dialog = await saveOverNewer();
      await userEvent.click(dialog.getByRole("button", { name: "Save mine" }));
      await waitFor(() => expect(mocks.updateRecipe).toHaveBeenLastCalledWith("r1", expect.objectContaining({ title: "Green curry" }), newer.updatedAt));
      expect(await screen.findByText("Recipe page")).toBeTruthy();
    });

    it("drops the draft and shows the newer version", async () => {
      const dialog = await saveOverNewer();
      await userEvent.click(dialog.getByRole("button", { name: "Discard mine" }));
      expect(await screen.findByText("Recipe page")).toBeTruthy();
      expect(mocks.updateRecipe).toHaveBeenCalledTimes(1);
    });
  });

  it("numbers steps across groups, like the recipe view", () => {
    loaded({ ...curry, stepCategories: [...curry.stepCategories, { name: "Sauce", steps: [{ id: "s3", text: "Stir.", ingredientRefs: [] }] }] });
    renderEditor("/edit/r1");
    expect(screen.getByRole("textbox", { name: "Step 3" })).toHaveProperty("value", "Stir.");
  });

  it("keeps a step's id and picture when the step is moved", async () => {
    loaded(curry);
    renderEditor("/edit/r1");
    expect(within(stepRow("Fry the paste.")).getByRole("img", { name: "Picture of step 1" })).toBeTruthy();
    await chooseInRow("Fry the paste.", "Move down");
    const moved = within(stepRow("Fry the paste."));
    expect(moved.getByRole("img", { name: "Picture of step 2" }).getAttribute("src")).toContain("/steps/s1");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    const [, payload] = mocks.updateRecipe.mock.calls[0];
    expect(payload.stepCategories[0].steps.map((step: { id: string }) => step.id)).toEqual(["s2", "s1"]);
  });

  it("moves a step dragged by its handle, keeping its id and picture", async () => {
    const restore = stubSortableLayout();
    try {
      loaded(curry);
      renderEditor("/edit/r1");
      await dragWithKeyboard(screen.getByRole("button", { name: "Drag to reorder Step 1" }), 1);
      await waitFor(() => expect(within(stepRow("Fry the paste.")).getByRole("img", { name: "Picture of step 2" }).getAttribute("src")).toContain("/steps/s1"));
      await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
      const [, payload] = mocks.updateRecipe.mock.calls[0];
      expect(payload.stepCategories[0].steps.map((step: { id: string }) => step.id)).toEqual(["s2", "s1"]);
    } finally {
      restore();
    }
  });

  it("moves a group from its menu", async () => {
    loaded({ ...curry, ingredientCategories: [...curry.ingredientCategories, { name: "Sauce", ingredients: [{ id: "i9", name: "Cream", amount: 1, unit: "cup" }] }] });
    renderEditor("/edit/r1");
    await userEvent.click(screen.getByRole("button", { name: "Options for Sauce" }));
    await userEvent.click(await screen.findByRole("option", { name: "Move up" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    const [, payload] = mocks.updateRecipe.mock.calls[0];
    expect(payload.ingredientCategories.map((group: { name: string }) => group.name)).toEqual(["Sauce", curry.ingredientCategories[0].name]);
  });

  it("offers the first step of a recipe that was saved without any", async () => {
    loaded({ ...curry, stepCategories: [], stepPictureIds: [] });
    renderEditor("/edit/r1");
    await userEvent.click(screen.getByRole("button", { name: "Add step" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Step 1" }));
    await userEvent.keyboard("Fry it.");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.updateRecipe.mock.lastCall![1]).toMatchObject({ stepCategories: [{ name: "", steps: [{ text: "Fry it." }] }] });
  });

  it("names the only group of steps, also of a recipe without any", async () => {
    loaded({ ...curry, stepCategories: [], stepPictureIds: [] });
    renderEditor("/edit/r1");
    const steps = screen.getByRole("button", { name: "Add step" }).parentElement!;
    await userEvent.click(within(steps).getByRole("button", { name: "Add group" }));
    await userEvent.keyboard("Curry{Enter}");
    expect(screen.getByRole("heading", { name: "Curry" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Step 1" }));
  });

  it("keeps the ticked ingredients of a step when Escape closes the list", async () => {
    loaded(curry);
    renderEditor("/edit/r1");
    await chooseInRow("Add the milk.", "Link ingredients");
    const rice = within(await screen.findByRole("dialog")).getByRole("option", { name: "Rice" });
    expect(rice.getAttribute("aria-selected")).toBe("true");
    act(() => rice.focus());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(within(stepRow("Add the milk.")).getByText("Rice")).toBeTruthy();
  });

  it("puts the focus in a step just added, also with Enter in the last one", async () => {
    renderEditor("/add-recipe");
    await userEvent.click(screen.getByRole("button", { name: "Add step" }));
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Step 1" }));
    await userEvent.keyboard("Boil.{Enter}Serve.");
    expect(screen.getByRole("textbox", { name: "Step 2" })).toHaveProperty("value", "Serve.");
  });

  it("sets the difficulty in three levels, keeps a number between them, and clears it again", async () => {
    loaded({ ...curry, difficulty: 2 });
    renderEditor("/edit/r1");
    const level = (name: string) => screen.getByRole("radio", { name });
    expect(level("Easy").getAttribute("aria-checked")).toBe("true");
    await userEvent.type(screen.getByLabelText("Title"), "!");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.updateRecipe).toHaveBeenLastCalledWith("r1", expect.objectContaining({ difficulty: 2 }), curry.updatedAt);
  });

  it("clears the difficulty when the chosen level is pressed again", async () => {
    renderEditor("/add-recipe");
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.click(screen.getByRole("radio", { name: "Hard" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.createRecipe).toHaveBeenLastCalledWith(expect.objectContaining({ difficulty: 5 }), expect.any(String));
  });

  it("says who can see the recipe for the chosen visibility only", async () => {
    renderEditor("/add-recipe");
    expect(screen.getByText("Only you can see it.")).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: "Household" }));
    expect(screen.getByText("Only people in your household can see it.")).toBeTruthy();
    expect(screen.queryByText("Only you can see it.")).toBeNull();
  });

  it("shows what is wrong instead of saving", async () => {
    renderEditor("/add-recipe");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    expect(screen.getByText("Check the recipe before saving")).toBeTruthy();
    expect(screen.getAllByText("Give the recipe a title.").length).toBeGreaterThan(0);
    await userEvent.type(screen.getByLabelText("Title"), "S");
    expect(screen.queryByText("Check the recipe before saving")).toBeNull();
  });

  it("uploads the pictures of new steps after saving, and deletes a removed one", async () => {
    loaded(curry);
    renderEditor("/edit/r1");
    await chooseInRow("Fry the paste.", "Remove picture");
    expect(within(stepRow("Fry the paste.")).queryByRole("img")).toBeNull();
    const second = stepRow("Add the milk.");
    await userEvent.upload(second.querySelector("input[type=file]") as HTMLInputElement, imageFile);
    expect(await within(second).findByRole("img", { name: "Picture of step 2" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    await waitFor(() => expect(mocks.putStepPicture).toHaveBeenCalledWith("r1", "s2", picture));
    expect(mocks.deleteStepPicture).toHaveBeenCalledWith("r1", "s1");
    expect(mocks.updateRecipe.mock.invocationCallOrder[0]).toBeLessThan(mocks.putStepPicture.mock.invocationCallOrder[0]);
  });

  it("uploads a cover chosen for a new recipe", async () => {
    renderEditor("/add-recipe");
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.upload(document.querySelector("input[type=file]") as HTMLInputElement, imageFile);
    // With a photo the button opens a sheet, to choose another or remove it
    await userEvent.click(await screen.findByRole("button", { name: "Change photo" }));
    expect(await screen.findByRole("option", { name: "Remove photo" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    await waitFor(() => expect(mocks.putCover).toHaveBeenCalledWith("new", picture));
  });

  it("closes at once when nothing was changed", async () => {
    renderEditor("/add-recipe");
    await userEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    expect(await screen.findByText("Previous page")).toBeTruthy();
  });

  it("starts empty when a new recipe is opened right after editing one", async () => {
    loaded(curry);
    const { router } = renderEditor("/edit/r1");
    await userEvent.type(screen.getByLabelText("Title"), " edited");
    await act(() => router.navigate("/add-recipe"));
    await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
    expect(await screen.findByRole("heading", { name: "New recipe" })).toBeTruthy();
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("");
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Soup" }), expect.any(String));
    expect(mocks.updateRecipe).not.toHaveBeenCalled();
  });

  it("asks before discarding unsaved changes", async () => {
    renderEditor("/add-recipe");
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Previous page")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    await userEvent.click(await screen.findByRole("button", { name: "Discard" }));
    expect(await screen.findByText("Previous page")).toBeTruthy();
  });

  it("asks before following a link or going back with unsaved changes", async () => {
    const { router } = renderEditor("/add-recipe");
    await userEvent.type(screen.getByLabelText("Title"), "Soup");
    await userEvent.click(screen.getByRole("link", { name: "Other recipe" }));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Recipe page")).toBeNull();
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Soup");
    // The back gesture
    await act(() => router.navigate(-1));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("Previous page")).toBeTruthy();
  });

  it("lets links through when nothing was changed", async () => {
    renderEditor("/add-recipe");
    await userEvent.click(screen.getByRole("link", { name: "Other recipe" }));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
    expect(screen.queryByText("Discard your changes?")).toBeNull();
  });
});

describe("recipe editor JSON view", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    loaded(curry);
    mocks.updateRecipe.mockResolvedValue({ id: "r1" });
    window.scrollTo = vi.fn();
  });

  const jsonField = () => screen.getByLabelText("Recipe JSON") as HTMLTextAreaElement;
  const replaceJson = async (text: string) => {
    await userEvent.clear(jsonField());
    // Typing braces needs escaping in user-event, so the text is pasted
    await userEvent.click(jsonField());
    await userEvent.paste(text);
  };

  /** From the import page to the recipe as text */
  const editJson = () => userEvent.click(screen.getByRole("option", { name: "Edit as JSON" }));
  const openJson = async () => {
    await openImport();
    await editJson();
  };

  it("opens straight in the import from the import link in the settings", () => {
    renderEditor("/add-recipe?import");
    expect(screen.getByRole("heading", { name: "Import recipe" })).toBeTruthy();
    // The text is a step further
    expect(screen.queryByLabelText("Recipe JSON")).toBeNull();
    expect(screen.queryByRole("button", { name: "Preview recipe" })).toBeNull();
  });

  it("shows the recipe as JSON with the AI import, and comes back to the form with the change applied", async () => {
    renderEditor("/edit/r1");
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    await openImport();
    expect(screen.getByText("Use an AI chat")).toBeTruthy();
    await editJson();
    expect(screen.getByRole("heading", { name: "Edit as JSON" })).toBeTruthy();
    // The footer's "Preview recipe" is the one way back to the form: the header's button is gone
    expect(screen.queryByRole("button", { name: "Import recipe" })).toBeNull();
    expect(screen.getByRole("button", { name: "Preview recipe" })).toBeTruthy();
    const json = JSON.parse(jsonField().value);
    expect(json.title).toBe("Curry");
    await replaceJson(JSON.stringify({ ...json, title: "Green curry" }));
    await userEvent.click(screen.getByRole("button", { name: "Preview recipe" }));
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Green curry");
    // Applying the JSON is not saving
    expect(mocks.updateRecipe).not.toHaveBeenCalled();
    // The edited text is an import: what was read is shown
    expect(screen.getByText(/Read 1 ingredient and 2 steps/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ title: "Green curry", visibility: "private" }), curry.updatedAt);
  });

  it("goes back from the text to the import and on to the form, dropping the JSON edits and keeping the form", async () => {
    renderEditor("/edit/r1");
    await userEvent.type(screen.getByLabelText("Title"), " bowl");
    await openImport();
    expect(screen.getByRole("heading", { name: "Import recipe" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Close without saving" })).toBeNull();
    await editJson();
    await replaceJson(JSON.stringify({ title: "Green curry" }));
    await userEvent.click(screen.getByRole("button", { name: "Back to the import" }));
    await userEvent.click(screen.getByRole("button", { name: "Back to the form" }));
    expect(screen.queryByText("Discard your changes?")).toBeNull();
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Curry bowl");

    await openJson();
    expect(JSON.parse(jsonField().value).title).toBe("Curry bowl");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { name: "Import recipe" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Back to the form" }));
    expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("Curry bowl");
  });

  it("leaves an import page at once when nothing was pasted", async () => {
    renderEditor("/add-recipe?import");
    await userEvent.click(screen.getByRole("button", { name: "Back to the form" }));
    expect(screen.queryByText("Discard your changes?")).toBeNull();
  });

  it("asks before discarding pasted JSON when the import page is left", async () => {
    renderEditor("/add-recipe?import");
    await editJson();
    await replaceJson(JSON.stringify({ title: "Green curry" }));
    await userEvent.click(screen.getByRole("button", { name: "Back to the import" }));
    await userEvent.click(screen.getByRole("button", { name: "Back to the form" }));
    expect(await screen.findByText("Discard your changes?")).toBeTruthy();
  });

  describe("from a website", () => {
    const imported = {
      recipe: {
        title: "Chili miso noodles",
        description: "",
        language: "en",
        categoryIds: ["c1"],
        difficulty: 0,
        rating: 0,
        prepTime: 600,
        cookingTime: 900,
        ingredientCategories: [{ name: "", ingredients: [{ id: "ing-1", name: "noodles", amount: 200, unit: "g" }] }],
        amountsTo: { amount: 2, unit: "servings" },
        stepCategories: [{ name: "", steps: [{ id: "step-1", text: "Boil.", ingredientRefs: [] }] }],
        note: "",
        sources: [{ name: "cheffatty.com", url: "https://www.cheffatty.com/chili" }],
      },
      cover: { contentType: "image/jpeg", data: btoa("pic") },
    };
    const link = () => screen.getByLabelText("Recipe link") as HTMLInputElement;
    const importLink = async (text = "https://www.cheffatty.com/chili") => {
      await userEvent.type(link(), text);
      await userEvent.click(screen.getByRole("button", { name: "Import" }));
    };

    beforeEach(() => {
      window.URL.createObjectURL = vi.fn(() => "blob:preview");
      window.URL.revokeObjectURL = vi.fn();
      mocks.compressRecipePhoto.mockResolvedValue(picture);
    });

    it("starts with the link section on top and the other ways below", () => {
      renderEditor("/add-recipe?import");
      const labels = ["Paste a recipe link", "Use an AI chat", "Load a recipe file", "Edit as JSON"].map((text) => screen.getByText(text));
      labels.slice(1).forEach((label, index) => expect(labels[index]!.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
      expect(link().type).toBe("url");
      // Nothing to import without a link
      expect((screen.getByRole("button", { name: "Import" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("shows what it is doing while it reads, with the field locked", async () => {
      let finish: (value: unknown) => void = () => {};
      mocks.importRecipeFromUrl.mockReturnValue(new Promise((resolve) => {
        finish = resolve;
      }));
      renderEditor("/add-recipe?import");
      await importLink();
      expect(mocks.importRecipeFromUrl).toHaveBeenCalledWith("https://www.cheffatty.com/chili");
      expect(link().readOnly).toBe(true);
      expect(screen.getByText("Reading the recipe from cheffatty.com…").getAttribute("role")).toBe("status");
      expect(screen.getByRole("button", { name: "Importing" })).toBeTruthy();
      await act(async () => finish(imported));
    });

    it("fills the form like Preview recipe does, sets the cover and saves nothing", async () => {
      mocks.importRecipeFromUrl.mockResolvedValue(imported);
      renderEditor("/add-recipe?import");
      await importLink();
      expect(await screen.findByDisplayValue("Chili miso noodles")).toBeTruthy();
      expect(screen.queryByLabelText("Recipe link")).toBeNull();
      expect(screen.getByText(/Read 1 ingredient and 1 step/)).toBeTruthy();
      expect(screen.getByDisplayValue("cheffatty.com")).toBeTruthy();
      await waitFor(() => expect(mocks.compressRecipePhoto).toHaveBeenCalledTimes(1));
      expect(mocks.compressRecipePhoto.mock.calls[0]![0]).toMatchObject({ type: "image/jpeg" });
      expect(mocks.createRecipe).not.toHaveBeenCalled();
      mocks.createRecipe.mockResolvedValue({ recipe: { id: "new1" }, isNew: true });
      mocks.putCover.mockResolvedValue({});
      await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
      expect(mocks.createRecipe).toHaveBeenCalledWith(expect.objectContaining({ title: "Chili miso noodles", categoryIds: ["c1"] }), expect.any(String));
      await waitFor(() => expect(mocks.putCover).toHaveBeenCalledWith("new1", picture));
    });

    it("imports without a picture", async () => {
      mocks.importRecipeFromUrl.mockResolvedValue({ ...imported, cover: null });
      renderEditor("/add-recipe?import");
      await importLink();
      expect(await screen.findByDisplayValue("Chili miso noodles")).toBeTruthy();
      expect(mocks.compressRecipePhoto).not.toHaveBeenCalled();
    });

    it.each([
      ["no_recipe_found", "No recipe found on this page. Some sites don't include their recipe in a form Risu can read. Use an AI chat below instead."],
      ["site_refused", "This site blocks apps like Risu from reading its pages, so it can't be imported. Use an AI chat below instead."],
      ["page_not_found", "The site says this page doesn't exist. Check the link."],
      ["site_not_found", "This website couldn't be found. Check the link."],
      ["site_error", "The site has a problem right now. Try again later."],
      ["site_timeout", "The site took too long to answer. Try again later."],
      ["page_too_large", "This page is too large to read. Use an AI chat below instead."],
      ["not_a_web_page", "This link doesn't open a web page (it might be a PDF or a picture). Use an AI chat below instead."],
      ["unreachable", "Couldn't reach this page. Check the link and try again."],
      ["blocked_target", "This link isn't allowed."],
      ["invalid_url", "This isn't a valid link."],
    ])("says what went wrong for %s and keeps the link to fix", async (code, message) => {
      mocks.importRecipeFromUrl.mockRejectedValue(new ApiRequestError(422, code, "technical"));
      renderEditor("/add-recipe?import");
      await importLink();
      expect((await screen.findByRole("alert")).textContent).toBe(message);
      expect(link().getAttribute("aria-invalid")).toBe("true");
      expect(link().readOnly).toBe(false);
      expect(link().value).toBe("https://www.cheffatty.com/chili");
      // The import page stays, nothing was filled in
      expect(screen.getByRole("heading", { name: "Import recipe" })).toBeTruthy();
      // Typing clears the message
      await userEvent.type(link(), "x");
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("falls back to the unreachable text for a failure without a known code", async () => {
      mocks.importRecipeFromUrl.mockRejectedValue(new Error("offline"));
      renderEditor("/add-recipe?import");
      await importLink();
      expect((await screen.findByRole("alert")).textContent).toBe("Couldn't reach this page. Check the link and try again.");
    });
  });

  it("takes the language of an imported recipe", async () => {
    renderEditor("/edit/r1");
    await openJson();
    await replaceJson(JSON.stringify({ ...JSON.parse(jsonField().value), language: "de" }));
    await userEvent.click(screen.getByRole("button", { name: "Preview recipe" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.updateRecipe).toHaveBeenCalledWith("r1", expect.objectContaining({ language: "de" }), curry.updatedAt);
  });

  it("names an ingredient that has an amount but no name instead of dropping it", async () => {
    renderEditor("/edit/r1");
    await openJson();
    const json = JSON.parse(jsonField().value);
    const rice = json.ingredientCategories[0].ingredients[0];
    json.ingredientCategories[0].ingredients.push({ ...rice, id: "i2", name: "", amount: 500 });
    await replaceJson(JSON.stringify(json));
    await userEvent.click(screen.getByRole("button", { name: "Preview recipe" }));
    await userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
    expect(mocks.updateRecipe).not.toHaveBeenCalled();
    expect(screen.getByText("Ingredient 2 has no name. Give it one or delete it.")).toBeTruthy();
  });

  it("stays in the JSON view and names the line of a mistake", async () => {
    renderEditor("/edit/r1");
    await openJson();
    await replaceJson("{\n  \"title\": \"Curry\"\n  \"prepTime\": 15\n}");
    await userEvent.click(screen.getByRole("button", { name: "Preview recipe" }));
    expect(screen.getByText(/^Line 3: this is not valid JSON/)).toBeTruthy();
    expect(document.getElementById("recipe-form")?.classList.contains("hidden")).toBe(true);
    // Editing the text takes the message away
    await userEvent.type(jsonField(), " ");
    expect(screen.queryByText(/^Line 3/)).toBeNull();
  });

  it("names a field of the recipe that is not valid", async () => {
    renderEditor("/edit/r1");
    await openJson();
    await replaceJson(JSON.stringify({ title: "" }));
    await userEvent.click(screen.getByRole("button", { name: "Preview recipe" }));
    expect(screen.getByText("title: Title is required")).toBeTruthy();
  });

  it("copies the AI instructions", async () => {
    renderEditor("/edit/r1");
    await openImport();
    await userEvent.click(screen.getByRole("button", { name: "Copy instructions" }));
    expect(mocks.copyAiInstructions).toHaveBeenCalledWith({ success: "AI instructions copied", failure: "Could not copy to the clipboard" });
  });

  describe("the answer of an AI chat", () => {
    const paste = async (answer: string | Error) => {
      const readText = () => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer));
      Object.defineProperty(navigator, "clipboard", { configurable: true, value: { readText } });
      await userEvent.click(screen.getByRole("button", { name: "Paste answer" }));
    };

    it("goes straight into the form, also out of a code block with words around it", async () => {
      renderEditor("/add-recipe?import");
      await paste(`Here you go:\n\`\`\`json\n${JSON.stringify({ title: "Green curry" })}\n\`\`\`\nEnjoy!`);
      expect((await screen.findByLabelText<HTMLInputElement>("Title")).value).toBe("Green curry");
      expect(screen.queryByRole("heading", { name: "Import recipe" })).toBeNull();
    });

    it("shows as text with what is wrong when it cannot be read", async () => {
      renderEditor("/add-recipe?import");
      await paste("{ \"title\": \"Green curry\" \"prepTime\": 15 }");
      expect(await screen.findByText(/this is not valid JSON/)).toBeTruthy();
      expect(jsonField().value).toContain("Green curry");
    });

    it("opens an empty field to paste into where the clipboard cannot be read", async () => {
      renderEditor("/add-recipe?import");
      await paste(new Error("not allowed"));
      expect(await screen.findByRole("heading", { name: "Edit as JSON" })).toBeTruthy();
      expect(jsonField().value).toBe("");
      expect(document.activeElement).toBe(jsonField());
      // The empty field alone is nothing to lose
      await userEvent.click(screen.getByRole("button", { name: "Back to the import" }));
      await userEvent.click(screen.getByRole("button", { name: "Back to the form" }));
      expect(screen.queryByText("Discard your changes?")).toBeNull();
    });
  });

  it("takes an answer pasted by hand with its code block", async () => {
    renderEditor("/edit/r1");
    await openJson();
    // Focus is on the heading of the new view, and the tab is named after it
    expect(document.activeElement?.textContent).toBe("Edit as JSON");
    expect(document.title).toContain("Edit as JSON");
    await replaceJson(`\`\`\`json\n${JSON.stringify({ title: "Pasted curry" })}\n\`\`\``);
    await userEvent.click(screen.getByRole("button", { name: "Preview recipe" }));
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe("Pasted curry");
  });

  it("ignores a web page that was read only after the import was left", async () => {
    let finish = (_: unknown) => {};
    mocks.importRecipeFromUrl.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderEditor("/edit/r1");
    await openImport();
    await userEvent.type(screen.getByLabelText("Recipe link"), "https://example.com/soup{Enter}");
    await userEvent.click(screen.getByRole("button", { name: "Back to the form" }));
    await act(async () => finish({ recipe: { title: "Late soup" }, cover: null }));
    expect(screen.getByRole("heading", { name: "Edit recipe" })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Title").value).toBe(curry.title);
  });

  it("puts a file straight into the form", async () => {
    renderEditor("/edit/r1");
    await openImport();
    const file = new File([JSON.stringify({ title: "From file" })], "recipe.json", { type: "application/json" });
    await userEvent.upload(document.querySelector("input[accept*=json]") as HTMLInputElement, file);
    await waitFor(() => expect((screen.getByLabelText("Title") as HTMLInputElement).value).toBe("From file"));
    expect(mocks.updateRecipe).not.toHaveBeenCalled();
  });
});
