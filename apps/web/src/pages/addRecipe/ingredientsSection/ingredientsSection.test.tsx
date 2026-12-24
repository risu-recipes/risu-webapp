import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { RecipeDraft } from "../../../models/recipe";
import { testAmbiguous, testFoods, testHints } from "@risu/shared/foods/testFoods";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "../../../hooks/useFoodIndex";
import { getDefaultRecipe } from "../../../models/recipe";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { dragWithKeyboard, stubSortableLayout } from "../../../test/sortableLayout";
import { RecipeEditor } from "../recipeEditor/recipeEditor";

// The ingredients inside the whole editor: what is typed has to reach saving, the unsaved changes and the backup
const mocks = vi.hoisted(() => ({ createRecipe: vi.fn() }));
vi.mock("../../../contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false, isAdmin: false }) }));
vi.mock("../../../hooks/useCategories", () => ({ useCategories: () => [] }));
vi.mock("../../../api/recipes", () => ({ createRecipe: mocks.createRecipe, updateRecipe: vi.fn(), getRecipe: vi.fn(), importRecipeFromUrl: vi.fn() }));
const foods: FoodNameEntry[] = testFoods.map((food) => ({ ...food, parent: null, image: null, aisle: "other", uses: 0 }));
vi.mock("../../../api/foods", () => ({ getFoodNames: () => Promise.resolve({ foods, ambiguous: testAmbiguous, hints: testHints }) }));

const rice = { id: "i1", name: "Rice", amount: 200, unit: "g" };
const onion = { id: "i2", name: "Red onion", amount: 1, unit: "", info: "chopped" };
const love = { id: "i3", name: "A splash of love", amount: 0, unit: "" };
const recipeWith = (ingredientCategories: RecipeDraft["ingredientCategories"], patch: Partial<RecipeDraft> = {}): RecipeDraft => ({ ...getDefaultRecipe("en"), title: "Curry", ingredientCategories, ...patch });
const curry = () => recipeWith([{ name: "", ingredients: [rice, onion, love] }]);

const renderEditor = (initialRecipe: RecipeDraft = curry()) => renderWithProviders(<RecipeEditor initialRecipe={initialRecipe} />, { route: "/add-recipe", path: "/add-recipe", otherRoutes: { "/": "Home", "/recipe/:id": "Recipe page" } });

const rows = () => [...document.querySelectorAll<HTMLElement>("[data-ingredient]")];
const row = (name: string) => rows().find((element) => element.textContent?.includes(name))!;
const line = () => screen.queryByRole("group", { name: "New ingredient" });
const amount = () => within(line()!).getByRole("textbox", { name: "Amount" }) as HTMLInputElement;
const unit = () => within(line()!).getByRole("combobox", { name: "Unit" }) as HTMLInputElement;
const name = () => within(line()!).getByRole("combobox", { name: "Ingredient" }) as HTMLInputElement;
const addIngredient = () => userEvent.click(screen.getAllByRole("button", { name: "Add ingredient" }).at(-1)!);
const saveRecipe = () => userEvent.click(screen.getByRole("button", { name: "Save recipe" }));
const savedGroups = () => (mocks.createRecipe.mock.lastCall![0] as RecipeDraft).ingredientCategories;
const openSheet = async (text: string) => {
  await userEvent.click(row(text));
  return within(await screen.findByRole("dialog", { name: "Edit ingredient" }));
};
const addGroup = () => userEvent.click(screen.getAllByRole("button", { name: "Add group" })[0]!);
const chooseGroup = async (entry: string) => userEvent.click(within(await screen.findByRole("dialog", { name: "Add group" })).getByRole("option", { name: entry }));
const sheetClosed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  resetFoodIndexCache();
  mocks.createRecipe.mockResolvedValue({ id: "new" });
  window.scrollTo = vi.fn();
});

describe("typing ingredients", () => {
  it("starts a new recipe with a line to type in, and nothing unsaved", async () => {
    const { router } = renderEditor({ ...getDefaultRecipe("en") });
    expect(line()).toBeTruthy();
    expect(rows()).toHaveLength(0);
    await userEvent.click(amount());
    await userEvent.click(screen.getByRole("button", { name: "Close without saving" }));
    expect(screen.queryByText("Discard your changes?")).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  });

  it("types one ingredient after the other: Enter goes from the name to the amount, the unit and the next line", async () => {
    renderEditor(recipeWith([{ name: "", ingredients: [] }]));
    await addIngredient();
    const input = name();
    expect(document.activeElement).toBe(input);
    await userEvent.keyboard("Broth{Enter}");
    // The number is selected, to be typed over
    expect(document.activeElement).toBe(amount());
    await userEvent.keyboard("250{Enter}");
    expect(document.activeElement).toBe(unit());
    await userEvent.keyboard("ml{Enter}");
    // The same field again, so the phone keyboard stays open
    expect(document.activeElement).toBe(input);
    await waitFor(() => expect(name()).toBe(input));
    expect([input.value, amount().value, unit().value]).toEqual(["", "1", ""]);
    expect(rows().map((element) => element.textContent)).toEqual([expect.stringContaining("250 mlBroth")]);
    await userEvent.keyboard("Eggs{Enter}3{Enter}{Enter}Salt");
    await userEvent.keyboard("{Escape}");
    await saveRecipe();
    expect(savedGroups()[0]!.ingredients).toMatchObject([{ name: "Broth", amount: 250, unit: "ml" }, { name: "Eggs", amount: 3, unit: "" }, { name: "Salt", amount: 1, unit: "" }]);
  });

  it("picks foods and units by tap: a food leads to its amount, a unit to the next line", async () => {
    renderEditor(recipeWith([{ name: "", ingredients: [] }]));
    await addIngredient();
    const input = name();
    await userEvent.keyboard("red oni");
    await userEvent.click(await screen.findByRole("option", { name: /Red onion/ }));
    expect(document.activeElement).toBe(amount());
    await userEvent.keyboard("250{Enter}");
    await userEvent.click(await screen.findByRole("option", { name: "g" }));
    // The next line, blank, with the focus in the same field, so the phone keyboard stays open
    expect(document.activeElement).toBe(input);
    await waitFor(() => expect([input.value, amount().value, unit().value]).toEqual(["", "1", ""]));
    expect(screen.queryByRole("option")).toBeNull();
    expect(rows().map((element) => element.textContent)).toEqual([expect.stringContaining("250 gRed onion")]);
    // Again with the keyboard, and the same unit
    await userEvent.keyboard("Broth{Enter}3{Enter}g{ArrowDown}{Enter}Salt{Escape}");
    await saveRecipe();
    expect(savedGroups()[0]!.ingredients).toMatchObject([{ name: "Red onion", amount: 250, unit: "g" }, { name: "Broth", amount: 3, unit: "g" }, { name: "Salt", amount: 1, unit: "" }]);
  });

  it("goes to the name after a unit was picked before there is one, and keeps the unit", async () => {
    renderEditor(recipeWith([{ name: "", ingredients: [] }]));
    await addIngredient();
    await userEvent.click(unit());
    await userEvent.click(await screen.findByRole("option", { name: "ml" }));
    expect(document.activeElement).toBe(name());
    expect(unit().value).toBe("ml");
    expect(rows()).toHaveLength(0);
  });

  it("goes to the name with Enter while there is none, and starts no next line", async () => {
    renderEditor();
    await addIngredient();
    await userEvent.keyboard("{Enter}");
    expect(document.activeElement).toBe(name());
    await userEvent.clear(amount());
    await userEvent.type(amount(), "4{Enter}");
    expect(document.activeElement).toBe(name());
    expect(amount().value).toBe("4");
    expect(rows()).toHaveLength(3);
  });

  it("closes the line when it is left: a filled one becomes a row, a blank one goes", async () => {
    renderEditor();
    await addIngredient();
    await userEvent.type(name(), "Salt{Escape}");
    await userEvent.click(screen.getByLabelText("Title"));
    await waitFor(() => expect(line()).toBeNull());
    expect(rows()).toHaveLength(4);
    await addIngredient();
    expect(line()).toBeTruthy();
    await userEvent.click(screen.getByLabelText("Title"));
    await waitFor(() => expect(line()).toBeNull());
    expect(rows()).toHaveLength(4);
  });

  it("keeps the line open while the focus moves inside it or the window loses it", async () => {
    renderEditor();
    await addIngredient();
    await userEvent.type(name(), "Red onion{Escape}");
    await userEvent.click(unit());
    // The open list of units hides the rest of the page from screen readers
    await userEvent.keyboard("{Escape}");
    expect(line()).toBeTruthy();
    // Another window: the blur names no new target, and the field is still the active one
    act(() => {
      unit().dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(line()).toBeTruthy();
    // The food sheet opened from the picture in the line belongs to it too
    await userEvent.click(line()!.querySelector(".food-picture")!);
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Food for this ingredient" })).getByRole("option", { name: /No food/ }));
    await sheetClosed();
    expect(line()!.querySelector(".food-picture")!.getAttribute("data-link")).toBe("none");
  });

  it("starts a new group with its name, and Enter goes on to its first line", async () => {
    renderEditor();
    await addIngredient();
    await addGroup();
    await chooseGroup("Add another group");
    // The line left blank is gone, the group's name has the focus
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Group name" })));
    expect(line()).toBeNull();
    await userEvent.keyboard("Sauce{Enter}");
    expect(screen.getByRole("heading", { name: "Sauce" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Group 1" })).toBeTruthy();
    expect(document.activeElement).toBe(name());
    await userEvent.type(name(), "Cream{Escape}");
    // Another line in the first group closes this one
    await userEvent.click(screen.getAllByRole("button", { name: "Add ingredient" })[0]!);
    await userEvent.type(name(), "Salt{Escape}");
    await saveRecipe();
    expect(savedGroups().map((group) => [group.name, group.ingredients.map((ingredient) => ingredient.name)])).toEqual([["", ["Rice", "Red onion", "A splash of love", "Salt"]], ["Sauce", ["Cream"]]]);
  });

  it("names the only group instead of adding a second one while it is empty", async () => {
    renderEditor({ ...getDefaultRecipe("en"), title: "Bread" });
    expect(line()).toBeTruthy();
    await addGroup();
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Group name" }));
    await userEvent.keyboard("Dough{Enter}");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Dough"]);
    await userEvent.type(name(), "Flour{Escape}");
    await saveRecipe();
    expect(savedGroups()).toMatchObject([{ name: "Dough", ingredients: [{ name: "Flour" }] }]);
  });

  it("lets the only group be named when it has ingredients, also after its name was emptied", async () => {
    renderEditor();
    for (const title of ["Base", ""]) {
      if (screen.queryByRole("heading", { level: 3 })) {
        await userEvent.click(screen.getByRole("button", { name: /^Options for / }));
        await userEvent.click(await screen.findByRole("option", { name: "Rename group" }));
      } else {
        await addGroup();
        await chooseGroup("Name this group");
      }
      const field = await screen.findByRole("textbox", { name: "Group name" });
      await waitFor(() => expect(document.activeElement).toBe(field));
      await userEvent.clear(field);
      await userEvent.type(field, `${title}{Enter}`);
    }
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    await addGroup();
    expect(await screen.findByRole("option", { name: "Name this group" })).toBeTruthy();
  });

  it("deletes a group without ingredients at once", async () => {
    renderEditor(recipeWith([{ name: "Curry", ingredients: [rice] }, { name: "Sauce", ingredients: [] }]));
    await userEvent.click(screen.getByRole("button", { name: "Options for Sauce" }));
    await userEvent.click(await screen.findByRole("option", { name: "Delete group" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Sauce" })).toBeNull();
  });

  it("renames, moves and deletes a group from its menu", async () => {
    renderEditor(recipeWith([{ name: "Curry", ingredients: [rice] }, { name: "Sauce", ingredients: [onion] }]));
    const menu = async (group: string, entry: string) => {
      await userEvent.click(screen.getByRole("button", { name: `Options for ${group}` }));
      await userEvent.click(await screen.findByRole("option", { name: entry }));
    };
    await menu("Curry", "Rename group");
    const field = await screen.findByRole("textbox", { name: "Group name" });
    await waitFor(() => expect(document.activeElement).toBe(field));
    await userEvent.type(field, " base{Enter}");
    expect(screen.queryByRole("textbox", { name: "Group name" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Curry base" }));
    await menu("Curry base", "Move down");
    expect(screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual(["Sauce", "Curry base"]);
    await menu("Sauce", "Delete group");
    const question = within(await screen.findByRole("alertdialog", { name: "Delete “Sauce”?" }));
    await userEvent.click(question.getByRole("button", { name: "Cancel" }));
    expect(rows()).toHaveLength(2);
    await menu("Sauce", "Delete group");
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete group" }));
    expect(rows().map((element) => element.dataset.ingredient)).toEqual(["i1"]);
    // The only group stays, where it is
    await userEvent.click(screen.getByRole("button", { name: "Options for Curry base" }));
    expect(screen.getAllByRole("option").map((item) => item.textContent)).toEqual(["Rename group"]);
  });

  it("opens the same menu from the title of a group as from its ⋯", async () => {
    renderEditor(recipeWith([{ name: "Curry", ingredients: [rice] }, { name: "Sauce", ingredients: [onion] }]));
    const entries = async (button: string) => {
      await userEvent.click(screen.getByRole("button", { name: button }));
      const menu = within(await screen.findByRole("dialog", { name: "Curry" }));
      const titles = menu.getAllByRole("option").map((entry) => entry.textContent);
      await userEvent.keyboard("{Escape}");
      await sheetClosed();
      return titles;
    };
    expect(await entries("Curry")).toEqual(["Rename group", "Move up", "Move down", "Delete group"]);
    expect(await entries("Curry")).toEqual(await entries("Options for Curry"));
  });

  it("backs up what is in an open line when the page goes away", async () => {
    renderEditor();
    await addIngredient();
    await userEvent.type(name(), "Half a wor{Escape}");
    act(() => {
      window.dispatchEvent(new Event("beforeunload"));
    });
    const [backup] = JSON.parse(localStorage.getItem("RecentRecipe:u1")!) as { recipe: RecipeDraft }[];
    expect(backup!.recipe.ingredientCategories[0]!.ingredients.at(-1)!.name).toBe("Half a wor");
  });
});

describe("ingredient rows", () => {
  it("show amount, unit, name and note, and a name without a food in grey", async () => {
    renderEditor();
    expect(rows().map((element) => element.textContent)).toEqual(["200 gRice", "1Red onionchopped", "to tasteA splash of love"]);
    await waitFor(() => expect(row("splash").querySelector("[data-unlinked]")).toBeTruthy());
    expect(row("splash").textContent).toContain("(not linked to a food)");
    expect(row("Red onion").querySelector("[data-unlinked]")).toBeNull();
    // No fields, x or menus of their own
    expect(line()).toBeNull();
    expect(screen.queryByRole("button", { name: /Options for/ })).toBeNull();
  });

  it("show an amount with all the decimals its field takes", () => {
    renderEditor(recipeWith([{ name: "", ingredients: [{ ...rice, amount: 0.125, unit: "l" }, { ...onion, amount: 0.004, unit: "g" }] }]));
    expect(row("Rice").textContent).toContain("0.125 l");
    expect(row("Red onion").textContent).toContain("0.004 g");
  });

  it("are moved by their handle", async () => {
    const restore = stubSortableLayout();
    try {
      renderEditor();
      await dragWithKeyboard(screen.getByRole("button", { name: "Drag to reorder Rice" }), 1);
      await waitFor(() => expect(rows().map((element) => element.dataset.ingredient)).toEqual(["i2", "i1", "i3"]));
    } finally {
      restore();
    }
  });

  it("show what a refused save found, until something is changed", async () => {
    renderEditor(recipeWith([{ name: "", ingredients: [rice, { ...onion, unit: "x".repeat(101) }] }]));
    await addIngredient();
    await userEvent.type(unit(), "kg{Escape}");
    await saveRecipe();
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    await waitFor(() => expect(line()).toBeNull());
    // Also after the line closed, and next to the list at the top
    expect(rows().at(-1)!.textContent).toBe("1 kgNo nameThis ingredient needs a name.");
    expect(row("Red onion").textContent).toContain("Unit is too long");
    expect(row("Rice").querySelector(".ingredient-row__problem")).toBeNull();
    expect(screen.getByText("Ingredient 3 has no name. Give it one or delete it.")).toBeTruthy();
    const sheet = await openSheet("No name");
    await userEvent.type(sheet.getByRole("combobox", { name: "Name" }), "Flour{Escape}");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await sheetClosed();
    expect(screen.queryByText("This ingredient needs a name.")).toBeNull();
  });
});

describe("ingredient sheet", () => {
  it("changes everything about an ingredient, and gives the focus back to its row", async () => {
    renderEditor();
    const sheet = await openSheet("Rice");
    await userEvent.clear(sheet.getByRole("textbox", { name: "Amount" }));
    await userEvent.type(sheet.getByRole("textbox", { name: "Amount" }), "1.5");
    await userEvent.clear(sheet.getByRole("combobox", { name: "Unit" }));
    await userEvent.type(sheet.getByRole("combobox", { name: "Unit" }), "kg{Escape}");
    await userEvent.clear(sheet.getByRole("combobox", { name: "Name" }));
    await userEvent.type(sheet.getByRole("combobox", { name: "Name" }), "Garlic{Escape}");
    await userEvent.type(sheet.getByRole("textbox", { name: "Note (optional)" }), " peeled ");
    await userEvent.click(sheet.getByRole("switch", { name: "Scales with servings" }));
    // Nothing in the recipe yet
    expect(row("Garlic")).toBeUndefined();
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await sheetClosed();
    expect(mocks.createRecipe).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(row("Garlic")));
    await saveRecipe();
    expect(savedGroups()[0]!.ingredients[0]).toEqual({ id: "i1", name: "Garlic", amount: 1.5, unit: "kg", info: "peeled", scales: false });
  });

  it("chooses a food in the food sheet and drops the note when it is emptied", async () => {
    renderEditor();
    const sheet = await openSheet("Red onion");
    await waitFor(() => expect(sheet.getByRole("option", { name: /^Food/ }).textContent).toContain("Red onion"));
    await userEvent.click(sheet.getByRole("option", { name: /^Food/ }));
    const foodSheet = within(await screen.findByRole("dialog", { name: "Food for this ingredient" }));
    await userEvent.click(foodSheet.getByRole("option", { name: /No food/ }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Food for this ingredient" })).toBeNull());
    expect(sheet.getByRole("option", { name: /^Food/ }).textContent).toContain("No food");
    await userEvent.clear(sheet.getByRole("textbox", { name: "Note (optional)" }));
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await sheetClosed();
    await saveRecipe();
    expect(savedGroups()[0]!.ingredients[1]).toEqual({ id: "i2", name: "Red onion", amount: 1, unit: "", food: "none" });
  });

  it("needs a name and says so at the field", async () => {
    renderEditor();
    const sheet = await openSheet("Rice");
    const field = sheet.getByRole("combobox", { name: "Name" });
    await userEvent.clear(field);
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    expect(sheet.getByText("This ingredient needs a name.")).toBeTruthy();
    expect(document.activeElement).toBe(field);
    await userEvent.type(field, "Barley");
    expect(sheet.queryByText("This ingredient needs a name.")).toBeNull();
    await userEvent.type(sheet.getByRole("textbox", { name: "Note (optional)" }), "pearl");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await sheetClosed();
    expect(row("Barley").textContent).toContain("pearl");
    expect(mocks.createRecipe).not.toHaveBeenCalled();
  });

  it("changes nothing on Cancel, but counts as unsaved while it is open", async () => {
    const { router } = renderEditor();
    const sheet = await openSheet("Rice");
    await userEvent.type(sheet.getByRole("textbox", { name: "Note (optional)" }), "brown");
    act(() => {
      window.dispatchEvent(new Event("beforeunload"));
    });
    const [backup] = JSON.parse(localStorage.getItem("RecentRecipe:u1")!) as { recipe: RecipeDraft }[];
    expect(backup!.recipe.ingredientCategories[0]!.ingredients[0]!.info).toBe("brown");
    // The back gesture of a phone
    await act(() => router.navigate("/"));
    const question = within(await screen.findByRole("alertdialog"));
    await userEvent.click(question.getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await userEvent.click(sheet.getByRole("button", { name: "Cancel" }));
    await sheetClosed();
    expect(row("Rice").textContent).toBe("200 gRice (not linked to a food)");
    await act(() => router.navigate("/"));
    expect(await screen.findByText("Home")).toBeTruthy();
  });

  it("asks before Escape drops what was changed, an amount still being typed included", async () => {
    renderEditor();
    const sheet = await openSheet("Rice");
    await userEvent.clear(sheet.getByRole("textbox", { name: "Amount" }));
    await userEvent.type(sheet.getByRole("textbox", { name: "Amount" }), "300{Escape}");
    const question = async () => within(await screen.findByRole("alertdialog", { name: "Discard your changes?" }));
    expect((await question()).getByText("The changes you made to this ingredient are not saved.")).toBeTruthy();
    await userEvent.click((await question()).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect((sheet.getByRole("textbox", { name: "Amount" }) as HTMLInputElement).value).toBe("300");
    await userEvent.click(sheet.getByRole("textbox", { name: "Amount" }));
    await userEvent.keyboard("{Escape}");
    await userEvent.click((await question()).getByRole("button", { name: "Discard" }));
    await sheetClosed();
    expect(row("Rice").textContent).toContain("200 g");
  });

  it("closes with Escape at once when nothing was changed", async () => {
    renderEditor();
    const sheet = await openSheet("Red onion");
    const note = sheet.getByRole("textbox", { name: "Note (optional)" });
    await userEvent.type(note, "x{Backspace}");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await sheetClosed();
  });

  it("leaves nothing unsaved when it is saved without a change", async () => {
    const { router } = renderEditor(recipeWith([{ name: "", ingredients: [{ id: "i2", info: "chopped", food: "none", name: "Red onion", amount: 1, unit: "" }] }]));
    const sheet = await openSheet("Red onion");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await sheetClosed();
    await act(() => router.navigate("/"));
    expect(await screen.findByText("Home")).toBeTruthy();
  });

  it("moves from a picked food to the amount, and stays open", async () => {
    renderEditor();
    const sheet = await openSheet("Rice");
    const field = sheet.getByRole("combobox", { name: "Name" });
    await userEvent.clear(field);
    await userEvent.type(field, "red oni");
    await userEvent.click(await screen.findByRole("option", { name: /Red onion/ }));
    const sheetAmount = sheet.getByRole<HTMLInputElement>("textbox", { name: "Amount" });
    expect(document.activeElement).toBe(sheetAmount);
    await userEvent.keyboard("3");
    expect(sheetAmount.value).toBe("3");
    // A unit is picked without going anywhere, and its list closes
    await userEvent.clear(sheet.getByRole("combobox", { name: "Unit" }));
    await userEvent.click(await screen.findByRole("option", { name: "kg" }));
    await waitFor(() => expect(screen.queryByRole("option", { name: "kg" })).toBeNull());
    expect(document.activeElement).toBe(sheet.getByRole("combobox", { name: "Unit" }));
    expect(row("Rice").textContent).toContain("200 g");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    await sheetClosed();
    expect(row("Red onion").textContent).toContain("3 kg");
  });

  it("asks for the name first, then the amount and the unit", async () => {
    renderEditor();
    const sheet = await openSheet("Rice");
    const fields = [sheet.getByRole("combobox", { name: "Name" }), sheet.getByRole("textbox", { name: "Amount" }), sheet.getByRole("combobox", { name: "Unit" }), sheet.getByRole("textbox", { name: "Note (optional)" })];
    fields.slice(1).forEach((field, index) => expect(fields[index]!.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy());
  });

  it("deletes the ingredient and puts the focus on its neighbour, at last on Add ingredient", async () => {
    renderEditor();
    const remove = async (text: string) => {
      const sheet = await openSheet(text);
      await userEvent.click(sheet.getByRole("option", { name: "Delete ingredient" }));
      await sheetClosed();
    };
    await remove("Red onion");
    await waitFor(() => expect(document.activeElement).toBe(row("splash")));
    await remove("splash");
    await waitFor(() => expect(document.activeElement).toBe(row("Rice")));
    await remove("Rice");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add ingredient" })));
    await saveRecipe();
    expect(savedGroups()).toEqual([]);
  });
});
