import type { AdminFood, FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { Food } from "@risu/shared/foods/foodData";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { resetFoodIndexCache } from "@/hooks/useFoodIndex";
import { i18n } from "@/i18n/i18n";
import { renderWithProviders } from "@/test/renderWithProviders";
import { FoodEdit } from "./foodEdit";

const mocks = vi.hoisted(() => ({
  getAdminFood: vi.fn(),
  createFood: vi.fn(),
  updateFood: vi.fn(),
  deleteFood: vi.fn(),
  restoreFood: vi.fn(),
  resetFood: vi.fn(),
  searchUsda: vi.fn(),
  getFoodNames: vi.fn(),
  toast: Object.assign(vi.fn(() => "t1"), { close: vi.fn(), success: vi.fn(), danger: vi.fn() }),
}));

vi.mock("@/api/foods", () => mocks);
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const onion: Food = {
  id: "onion",
  names: { en: { name: "onion", plural: "onions", spellings: ["brown onion"] }, de: { name: "Zwiebel", plural: "Zwiebeln", spellings: [] } },
  parent: null,
  aisle: "produce",
  contains: [],
  units: { piece: 150 },
  density: null,
  nutrition: { kcal: 40, protein: 1.1, fat: 0.1, saturatedFat: null, carbs: 9.3, sugar: 4.2, fibre: 1.7, salt: 0 },
  keepsDays: 30,
  source: "usda:170000",
  image: "Onion",
};

const adminFood = (overrides: Partial<AdminFood> = {}): AdminFood => ({ food: onion, status: "builtIn", deleted: false, builtIn: onion, parent: null, ...overrides });

const nameEntry = (id: string, en: string, de: string): FoodNameEntry => ({
  id,
  names: { en: { name: en, plural: en, spellings: [] }, de: { name: de, plural: de, spellings: [] } },
  parent: null,
  image: null,
  aisle: "produce",
  contains: ["celery"],
  uses: 0,
});

const taken = (...path: (string | number)[]) => new ApiRequestError(409, "food_name_taken", "taken", [{ path: ["names", ...path], message: "" }]);

const row = (language: string) => screen.getByRole("option", { name: new RegExp(`^${language}`) });

const openNames = async (language: string) => {
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(`^${language}`) }));
  return screen.findByRole("dialog", { name: language });
};

const type = (sheet: HTMLElement, field: string, value: string) => fireEvent.change(within(sheet).getByRole("textbox", { name: field }), { target: { value } });

const renderEdit = (route = "/admin/foods/onion") =>
  renderWithProviders(<FoodEdit />, { route, path: route.startsWith("/admin/foods/new") ? "/admin/foods/new" : "/admin/foods/:id", otherRoutes: { "/admin/foods": "Food list" } });

describe("food page", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getAdminFood.mockResolvedValue(adminFood());
    mocks.updateFood.mockResolvedValue(adminFood({ status: "changed" }));
    mocks.createFood.mockResolvedValue(adminFood({ status: "own" }));
    mocks.getFoodNames.mockResolvedValue({ foods: [nameEntry("onion", "onion", "Zwiebel"), nameEntry("allium", "allium", "Lauchgewächs")], ambiguous: {}, hints: {} });
  });

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("shows a built-in food with its names and the closed sections' summaries", async () => {
    renderEdit();
    expect(await screen.findByRole("heading", { name: "onion" })).toBeTruthy();
    expect(screen.getByText("Built-in food. Your changes are kept as this server's version.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reset to built-in" })).toBeNull();
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Englishonion, onions · 1 more name", "GermanZwiebel, Zwiebeln"]);
    expect(screen.queryByRole("textbox", { name: "Name" })).toBeNull();
    expect(screen.getByRole("button", { name: /Weights.*piece 150 g/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Nutrition per 100 g.*40 kcal/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Keeps for.*30 days/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Source.*USDA 170000/ })).toBeTruthy();
  });

  it("saves the changed names and goes back", async () => {
    const { router } = renderEdit();
    const sheet = await openNames("English");
    const spelling = within(sheet).getByRole("textbox", { name: "Add a spelling" });
    fireEvent.change(spelling, { target: { value: "yellow onion" } });
    fireEvent.keyDown(spelling, { key: "Enter" });
    // Typed and not added: leaving the field adds it
    fireEvent.change(spelling, { target: { value: "red one" } });
    fireEvent.blur(spelling);
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(mocks.updateFood).not.toHaveBeenCalled();
    expect(row("English").textContent).toContain("onion, onions · 3 more names");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalled());
    const [id, input] = mocks.updateFood.mock.calls[0] as [string, { names: { en: { spellings: string[] } }; units: object }];
    expect(id).toBe("onion");
    expect(input.names.en.spellings).toEqual(["brown onion", "yellow onion", "red one"]);
    expect(input.units).toEqual({ piece: 150 });
    expect(mocks.toast.success).toHaveBeenCalledWith("Food saved");
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/foods"));
  });

  it("translates a food into a language, and out of it again", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ food: { ...onion, names: { en: onion.names.en } } }));
    renderEdit();
    let sheet = await openNames("German");
    type(sheet, "Name", "Zwiebel");
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(row("German").textContent).toBe("GermanZwiebel");
    sheet = await openNames("English");
    type(sheet, "Name", "");
    type(sheet, "Plural", "");
    // The spelling is left without a name
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(within(sheet).getByText("Give the food a name in this language")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: /Remove|Close/ }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(row("English").textContent).toBe("EnglishNot translated");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledWith("onion", expect.objectContaining({ names: { de: { name: "Zwiebel", plural: "", spellings: [] } } })));
  });

  it("drops what was typed in a sheet that is cancelled", async () => {
    renderEdit();
    const sheet = await openNames("German");
    type(sheet, "Name", "Bolle");
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(row("German").textContent).toBe("GermanZwiebel, Zwiebeln");
  });

  it("opens the names of the language when another food has one of them, and can be saved once it changed", async () => {
    mocks.updateFood.mockRejectedValueOnce(taken("de", "plural"));
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    const sheet = await screen.findByRole("dialog", { name: "German" });
    expect(mocks.toast.danger).toHaveBeenCalledWith("Another food already has this name");
    expect(within(sheet).getByText("Another food already has the name \"Zwiebeln\"")).toBeTruthy();
    // The row keeps saying it while the name stays
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    expect(row("German").textContent).toContain("Another food already has the name \"Zwiebeln\"");
    const again = await openNames("German");
    type(again, "Plural", "Bollen");
    expect(within(again).queryByText(/Another food/)).toBeNull();
    fireEvent.click(within(again).getByRole("button", { name: "Done" }));
    expect(row("German").textContent).toBe("GermanZwiebel, Bollen");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledTimes(2));
    expect(mocks.updateFood).toHaveBeenLastCalledWith("onion", expect.objectContaining({ names: expect.objectContaining({ de: { name: "Zwiebel", plural: "Bollen", spellings: [] } }) }));
  });

  it("asks for a name at the open fields of a new food, and takes one in any language", async () => {
    renderEdit("/admin/foods/new");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByText("Give the food a name in at least one language")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    const sheet = await openNames("German");
    type(sheet, "Name", "Grünkohl");
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.createFood).toHaveBeenCalledWith(expect.objectContaining({ names: { de: { name: "Grünkohl", plural: "", spellings: [] } } })));
  });

  it("says at the open fields of a new food when another food has its name", async () => {
    mocks.createFood.mockRejectedValue(taken("en", "name"));
    renderEdit("/admin/foods/new?name=Onion");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByText("Another food already has the name \"Onion\"")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says in a toast, not at the names, when a food cannot be restored because another food has one of its names", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ deleted: true }));
    mocks.restoreFood.mockRejectedValue(new ApiRequestError(409, "food_name_taken", "taken"));
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("Another food has one of this food's names now. Change the names here and save, or rename the other food first."));
    expect(screen.queryByText(/Another food already has/)).toBeNull();
    expect(screen.getByText(/This food is deleted/)).toBeTruthy();
  });

  it("names a deleted parent instead of showing its id", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({
      food: { ...onion, parent: "gone-allium" },
      parent: { id: "gone-allium", names: { en: { name: "wild allium" }, de: { name: "Wildlauch" } }, aisle: "produce", contains: ["celery"], status: "own", deleted: true },
    }));
    renderEdit();
    expect(await screen.findByRole("button", { name: "Part of wild allium (deleted)" })).toBeTruthy();
    expect(screen.queryByText("gone-allium")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledWith("onion", expect.objectContaining({ parent: "gone-allium" })));
  });

  it("resets a changed built-in food after asking", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ status: "changed", food: { ...onion, keepsDays: 99 } }));
    mocks.resetFood.mockResolvedValue(adminFood());
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Reset to built-in" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Reset to built-in" }));
    await waitFor(() => expect(mocks.resetFood).toHaveBeenCalledWith("onion"));
    expect(await screen.findByRole("button", { name: /Keeps for.*30 days/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Reset to built-in" })).toBeNull();
  });

  it("deletes a built-in food after saying how to bring it back", async () => {
    const { router } = renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Delete food" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("You can bring it back from Deleted.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(mocks.deleteFood).toHaveBeenCalledWith("onion"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/admin/foods"));
  });

  it("does not promise a way back for the admin's own food", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ status: "own", builtIn: null }));
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Delete food" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent).toContain("Recipes with this food go back to automatic matching.");
    expect(dialog.textContent).not.toContain("bring it back");
    expect(screen.queryByText("Built-in food. Your changes are kept as this server's version.")).toBeNull();
  });

  it("restores a deleted food", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ deleted: true }));
    mocks.restoreFood.mockResolvedValue(adminFood());
    renderEdit();
    expect(await screen.findByText(/This food is deleted/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete food" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => expect(mocks.restoreFood).toHaveBeenCalledWith("onion"));
    expect(await screen.findByRole("button", { name: "Delete food" })).toBeTruthy();
    expect(screen.queryByText(/This food is deleted/)).toBeNull();
  });

  it("fills in the nutrition from USDA, and Undo puts the old values back", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ food: { ...onion, nutrition: null, source: null } }));
    mocks.searchUsda.mockResolvedValue([{ id: 168_880, name: "Onions, raw", nutrition: { kcal: 40, protein: 1.1, fat: 0.1, saturatedFat: 0.04, carbs: 9.34, sugar: 4.24, fibre: 1.7, salt: 0.01 } }]);
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: /Nutrition per 100 g.*not set/ }));
    fireEvent.click(screen.getByRole("button", { name: "Fill in from USDA" }));
    expect(await screen.findByText(/Search about 7,800 foods/)).toBeTruthy();
    const row = await screen.findByRole("option", { name: /Onions, raw/ });
    expect(mocks.searchUsda).toHaveBeenCalledWith("onion");
    expect(row.textContent).toContain("kcal 40 · protein 1.1 · carbs 9.3 · fat 0.1 per 100 g");
    fireEvent.click(row);
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Energy (kcal)" }) as HTMLInputElement).value).toBe("40"));
    expect((screen.getByRole("textbox", { name: "Saturated fat (g)" }) as HTMLInputElement).value).toBe("0.04");
    expect(screen.getByRole("button", { name: /Source.*USDA 168880/ })).toBeTruthy();
    expect(mocks.toast).toHaveBeenCalledWith("Nutrition filled in from Onions, raw", expect.anything());

    const [, options] = mocks.toast.mock.calls[0] as unknown as [string, { actionProps: { "aria-label": string; "onPress": () => void } }];
    expect(options.actionProps["aria-label"]).toBe("Undo");
    options.actionProps.onPress();
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Energy (kcal)" }) as HTMLInputElement).value).toBe(""));
    expect(screen.getByRole("button", { name: /Source.*none/ })).toBeTruthy();
  });

  it("says when the USDA search failed, and searches again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.searchUsda.mockRejectedValueOnce(new Error("offline")).mockResolvedValue([]);
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: /Nutrition per 100 g/ }));
    fireEvent.click(screen.getByRole("button", { name: "Fill in from USDA" }));
    expect(await screen.findByText("Could not search the USDA list")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No USDA foods found")).toBeTruthy();
    expect(mocks.searchUsda).toHaveBeenCalledTimes(2);
  });

  it("sends an emptied nutrition value as not known", async () => {
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: /Nutrition per 100 g/ }));
    const salt = screen.getByRole("textbox", { name: "Salt (g)" });
    fireEvent.change(salt, { target: { value: "" } });
    fireEvent.blur(salt);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalled());
    const [, input] = mocks.updateFood.mock.calls[0] as [string, { nutrition: Record<string, number | null> }];
    expect(input.nutrition.salt).toBeNull();
    expect(input.nutrition.kcal).toBe(40);
  });

  it("chooses what the food is part of", async () => {
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Part of Nothing" }));
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search foods" }), { target: { value: "all" } });
    fireEvent.click(await screen.findByRole("option", { name: /allium/ }));
    expect(await screen.findByRole("button", { name: "Part of allium" })).toBeTruthy();
    expect(screen.getByText("Searches for onion find red onion too.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledWith("onion", expect.objectContaining({ parent: "allium" })));
  });

  it("says and changes what the food contains", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ food: { ...onion, contains: ["gluten", "soy"] } }));
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Contains Gluten, Soy" }));
    const sheet = await screen.findByRole("dialog", { name: "onion contains" });
    expect(within(sheet).getByRole("button", { name: "Soy" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(sheet).getByText("Fits vegan, vegetarian and pescetarian.")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Soy" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Fish" }));
    expect(within(sheet).getByText("Fits pescetarian.")).toBeTruthy();
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Contains Gluten, Fish" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledWith("onion", expect.objectContaining({ contains: ["gluten", "fish"] })));
  });

  it("says that a food is not checked until something or \"None of these\" is chosen", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({ status: "own", builtIn: null, food: { ...onion, contains: null } }));
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Contains Not checked yet" }));
    expect(screen.getByText("Say what it contains, for diets and allergies.")).toBeTruthy();
    const sheet = await screen.findByRole("dialog", { name: "onion contains" });
    expect(within(sheet).getByText("Choose what it contains, or \"None of these\".")).toBeTruthy();
    const none = within(sheet).getByRole("radio", { name: "None of these" });
    fireEvent.click(none);
    expect(none.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(within(sheet).getByRole("button", { name: "Milk" }));
    expect(none.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(none);
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    expect(await screen.findByRole("button", { name: "Contains None of the listed" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledWith("onion", expect.objectContaining({ contains: [] })));
  });

  it("shows what the parent contains, also a deleted or a newly chosen one, and keeps it inherited", async () => {
    mocks.getAdminFood.mockResolvedValue(adminFood({
      status: "own",
      builtIn: null,
      food: { ...onion, contains: null, parent: "gone-allium" },
      parent: { id: "gone-allium", names: { en: { name: "wild allium" } }, aisle: "produce", contains: ["milk"], status: "builtIn", deleted: true },
    }));
    renderEdit();
    expect(await screen.findByRole("button", { name: "Contains Milk" })).toBeTruthy();
    expect(screen.getByText("Same as wild allium (deleted).")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Part of/ }));
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search foods" }), { target: { value: "all" } });
    fireEvent.click(await screen.findByRole("option", { name: /allium/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Contains Celery" }));
    expect(screen.getByText("Same as allium.")).toBeTruthy();
    fireEvent.click(within(await screen.findByRole("dialog", { name: "onion contains" })).getByRole("button", { name: "Done" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(mocks.updateFood).toHaveBeenCalledWith("onion", expect.objectContaining({ parent: "allium", contains: null })));
  });

  it("says in the picker when the foods could not be loaded, and loads them again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    // The kind card's load and the picker's
    mocks.getFoodNames.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    renderEdit();
    fireEvent.click(await screen.findByRole("button", { name: "Part of Nothing" }));
    expect(await screen.findByText("Could not load the foods")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    fireEvent.change(await screen.findByRole("searchbox", { name: "Search foods" }), { target: { value: "all" } });
    expect(await screen.findByRole("option", { name: /allium/ })).toBeTruthy();
  });

  it("adds a food with the name from the address, in the app language", async () => {
    await i18n.changeLanguage("de");
    renderEdit("/admin/foods/new?name=Grünkohl");
    expect(await screen.findByRole("heading", { name: "Neues Lebensmittel" })).toBeTruthy();
    expect((screen.getByRole("textbox", { name: "Name auf Deutsch" }) as HTMLInputElement).value).toBe("Grünkohl");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["EnglischNicht übersetzt"]);
    expect(screen.queryByRole("button", { name: "Löschen" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Speichern" }));
    await waitFor(() => expect(mocks.createFood).toHaveBeenCalledWith(expect.objectContaining({ names: { de: { name: "Grünkohl", plural: "", spellings: [] } } })));
  });

  it("cuts a name from the address that is too long for a food", async () => {
    renderEdit(`/admin/foods/new?name=${"x".repeat(150)}`);
    expect((await screen.findByRole("textbox", { name: "Name in English" }) as HTMLInputElement).value).toBe("x".repeat(100));
  });

  it("puts the name into the language the address names", async () => {
    renderEdit("/admin/foods/new?name=Zzyzx%20Paste&language=de");
    expect((await screen.findByRole("textbox", { name: "Name in German" }) as HTMLInputElement).value).toBe("Zzyzx Paste");
  });

  it("asks for a name before adding", async () => {
    renderEdit("/admin/foods/new");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    expect((await screen.findAllByText("Give the food a name in at least one language")).length).toBeGreaterThan(0);
    expect(mocks.createFood).not.toHaveBeenCalled();
  });

  it("says when the food does not exist", async () => {
    mocks.getAdminFood.mockRejectedValue(new ApiRequestError(404, "not_found", "gone"));
    renderEdit("/admin/foods/nope");
    expect(await screen.findByText(/not found|doesn.t exist|gone/i)).toBeTruthy();
  });

  it("asks before it is left with changes, and not without", async () => {
    const { router } = renderEdit();
    const sheet = await openNames("English");
    type(sheet, "Name", "red onion");
    fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(() => router.navigate("/admin/foods"));
    const question = await screen.findByRole("alertdialog", { name: "Discard your changes?" });
    fireEvent.click(within(question).getByRole("button", { name: "Discard" }));
    expect(await screen.findByText("Food list")).toBeTruthy();
    await act(() => router.navigate("/admin/foods/onion"));
    await screen.findByRole("option", { name: /^English/ });
    await act(() => router.navigate("/admin/foods"));
    expect(await screen.findByText("Food list")).toBeTruthy();
  });
});
