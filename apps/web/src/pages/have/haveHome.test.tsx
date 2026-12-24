import type { CookMatch } from "@risu/shared/cook";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "../../hooks/useFoodIndex";
import { kitchenFoodList } from "../../test/foodFixtures";
import { makeOverview } from "../../test/recipeFixtures";
import { renderWithProviders } from "../../test/renderWithProviders";
import { HaveHome } from "./haveHome";

const mocks = vi.hoisted(() => ({
  getFoodNames: vi.fn(),
  getCookResults: vi.fn(),
  getCookSuggestions: vi.fn(),
  getStaples: vi.fn(),
  saveStaples: vi.fn(),
}));

vi.mock("../../api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
vi.mock("../../api/categories", () => ({ listCategories: () => Promise.resolve([{ id: "dinner", name: "Dinner", icon: "pot", tint: null, mealShare: null }]) }));
vi.mock("../../api/cook", () => ({
  getCookResults: mocks.getCookResults,
  getCookSuggestions: mocks.getCookSuggestions,
  getStaples: mocks.getStaples,
  saveStaples: mocks.saveStaples,
}));

const match = (id: string, title: string, uses: string[], missing: string[] = []): CookMatch => ({
  recipe: makeOverview({ id, title, prepTime: 900, cookingTime: 0 }),
  uses,
  missing,
});

const staples = { foodIds: ["salt", "black-pepper", "olive-oil", "butter", "flour", "sugar"], household: false };

const renderAt = (route: string) => renderWithProviders(<HaveHome />, { route });

describe("what I have", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    vi.clearAllMocks();
    mocks.getFoodNames.mockResolvedValue(kitchenFoodList);
    mocks.getCookSuggestions.mockResolvedValue({ foodIds: ["egg", "spinach", "feta"] });
    mocks.getStaples.mockResolvedValue(staples);
    mocks.getCookResults.mockResolvedValue({ ready: [], almost: [], twoMissing: [] });
  });

  it("starts with the foods the recipes use most, the staples and the start card, and loads no results", async () => {
    renderAt("/?view=have");
    const popular = await screen.findByRole("list", { name: "Your recipes use these most" });
    expect(within(popular).getAllByRole("button").map((button) => button.textContent)).toEqual(["Eggs", "Spinach", "Feta"]);
    expect(await screen.findByText(/black pepper, olive oil and 3 more count as there/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What can you cook today?" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Foods you have" }).getAttribute("placeholder")).toBe("Add what you have, like eggs");
    expect(mocks.getCookResults).not.toHaveBeenCalled();
  });

  it("adds a popular food with one tap and keeps it in the URL", async () => {
    const { router } = renderAt("/?view=have");
    await userEvent.click(await screen.findByRole("button", { name: "Spinach" }));
    expect(router.state.location.search).toBe("?view=have&foods=spinach");
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenCalledWith(["spinach"], "mine", undefined));
    expect(screen.getByRole("combobox", { name: "Foods you have" }).getAttribute("placeholder")).toBe("Add more");
  });

  it("keeps offering the popular foods not chosen yet, without the heading, and brings a removed one back", async () => {
    renderAt("/?view=have");
    const names = () => within(screen.getByRole("list", { name: "Your recipes use these most" })).getAllByRole("button").map((button) => button.textContent);
    await userEvent.click(await screen.findByRole("button", { name: "Spinach" }));
    await waitFor(() => expect(names()).toEqual(["Eggs", "Feta"]));
    expect(screen.queryByText("Your recipes use these most")).toBeNull();
    // The chip that took the place of the added one has the focus, so the keyboard can go on from there
    expect(document.activeElement?.textContent).toBe("Feta");
    await userEvent.click(screen.getByRole("button", { name: "Feta" }));
    await waitFor(() => expect(names()).toEqual(["Eggs"]));
    expect(document.activeElement?.textContent).toBe("Eggs");
    await userEvent.click(screen.getByRole("button", { name: "Remove Spinach" }));
    await waitFor(() => expect(names()).toEqual(["Eggs", "Spinach"]));
  });

  it("offers eight popular foods at the start and all of them once one is chosen", async () => {
    const foodIds = kitchenFoodList.foods.slice(0, 10).map((food) => food.id);
    mocks.getCookSuggestions.mockResolvedValue({ foodIds });
    renderAt("/?view=have");
    const chips = async () => within(await screen.findByRole("list", { name: "Your recipes use these most" })).getAllByRole("button");
    expect(await chips()).toHaveLength(8);
    await userEvent.click((await chips())[0]!);
    await waitFor(async () => expect(await chips()).toHaveLength(9));
  });

  it("groups the results, names the foods each recipe uses and misses, and folds the ones with two missing away", async () => {
    mocks.getCookResults.mockResolvedValue({
      ready: [match("r1", "Spinach omelette", ["egg", "spinach", "feta"])],
      almost: [match("r2", "Spinach pie", ["spinach", "feta"], ["filo-pastry"])],
      twoMissing: [match("r3", "Garlic eggs", ["egg"], ["garlic", "vinegar"])],
    });
    renderAt("/?view=have&foods=egg,spinach,feta");
    const ready = await screen.findByRole("list", { name: /Ready to cook/ });
    const omelette = within(ready).getByRole("link", { name: /Spinach omelette/ });
    expect(omelette.textContent).toContain("15 min · uses eggs, spinach, feta");
    expect(omelette.getAttribute("href")).toBe("/recipe/r1?have=egg%2Cspinach%2Cfeta");
    const almost = screen.getByRole("list", { name: /Almost/ });
    expect(screen.getByRole("heading", { name: "Almost 1 · one thing missing" })).toBeTruthy();
    expect(within(almost).getByText("Missing: filo pastry")).toBeTruthy();
    expect(screen.queryByText("Garlic eggs")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "1 recipe with 2 missing" }));
    expect(screen.getByText("Missing: garlic and vinegar")).toBeTruthy();
  });

  it("asks for everyone's recipes and a category through the URL", async () => {
    const { router } = renderAt("/?view=have&foods=egg");
    await userEvent.click(await screen.findByRole("radio", { name: "Everyone" }));
    expect(router.state.location.search).toBe("?view=have&foods=egg&from=everyone");
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenLastCalledWith(["egg"], "everyone", undefined));
    await userEvent.click(await screen.findByRole("radio", { name: "Dinner" }));
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenLastCalledWith(["egg"], "everyone", "dinner"));
  });

  it("takes a food away with its chip, and the last one with Backspace", async () => {
    const { router } = renderAt("/?view=have&foods=egg,spinach");
    await screen.findByText("Eggs");
    // The remove buttons are named in the app's language, by the food
    await userEvent.click(screen.getByRole("button", { name: "Remove Eggs" }));
    await waitFor(() => expect(router.state.location.search).toBe("?view=have&foods=spinach"));
    await userEvent.click(screen.getByRole("combobox", { name: "Foods you have" }));
    await userEvent.keyboard("{Backspace}");
    await waitFor(() => expect(router.state.location.search).toBe("?view=have"));
  });

  it("suggests foods while typing and adds the one picked", async () => {
    const { router } = renderAt("/?view=have");
    const field = await screen.findByRole("combobox", { name: "Foods you have" });
    await userEvent.type(field, "fet");
    await userEvent.click(await screen.findByRole("option", { name: "Feta" }));
    expect(router.state.location.search).toBe("?view=have&foods=feta");
    expect((field as HTMLInputElement).value).toBe("");
  });

  it("adds the first suggestion with Enter", async () => {
    const { router } = renderAt("/?view=have");
    const field = await screen.findByRole("combobox", { name: "Foods you have" });
    await userEvent.type(field, "fet");
    await screen.findByRole("option", { name: "Feta" });
    await userEvent.keyboard("{Enter}");
    expect(router.state.location.search).toBe("?view=have&foods=feta");
    expect((field as HTMLInputElement).value).toBe("");
  });

  it("names the chosen foods and the field apart", async () => {
    renderAt("/?view=have&foods=egg");
    expect(await screen.findByRole("grid", { name: "Chosen foods" })).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Foods you have" })).toBeTruthy();
  });

  it("shows the loading rows, not the empty state, while the first search loads", async () => {
    let answer!: (results: { ready: CookMatch[]; almost: CookMatch[]; twoMissing: CookMatch[] }) => void;
    mocks.getCookResults.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderAt("/?view=have");
    await userEvent.click(await screen.findByRole("button", { name: "Spinach" }));
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenCalled());
    expect(screen.queryByText("No recipes for these foods yet")).toBeNull();
    expect(screen.getAllByRole("status", { name: "Loading" }).length).toBeGreaterThan(0);
    answer({ ready: [match("r1", "Spinach omelette", ["spinach"])], almost: [], twoMissing: [] });
    expect(await screen.findByText("Spinach omelette")).toBeTruthy();
  });

  it("puts the foods always at home above the choice of recipes", async () => {
    renderAt("/?view=have&foods=egg");
    const line = await screen.findByText(/count as there/);
    const scope = screen.getByRole("radiogroup", { name: "Which recipes" });
    expect(line.compareDocumentPosition(scope) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("shows an empty state when nothing matches", async () => {
    renderAt("/?view=have&foods=egg");
    expect(await screen.findByText("No recipes for these foods yet")).toBeTruthy();
  });

  it("edits the staples in their sheet and saves them when done", async () => {
    mocks.saveStaples.mockImplementation((foodIds: string[]) => Promise.resolve({ foodIds, household: false }));
    renderAt("/?view=have");
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Only you see this list/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Sugar" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Garlic" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(mocks.saveStaples).toHaveBeenCalledWith(["salt", "black-pepper", "olive-oil", "butter", "flour", "garlic"]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText(/salt, black pepper, olive oil and 3 more/)).toBeTruthy();
    // The foods offered leave the staples out, so they load again
    await waitFor(() => expect(mocks.getCookSuggestions).toHaveBeenCalledTimes(2));
  });

  it("shows the staples above the results too, and loads the results again after they changed", async () => {
    mocks.saveStaples.mockImplementation((foodIds: string[]) => Promise.resolve({ foodIds, household: false }));
    mocks.getCookResults.mockResolvedValue({ ready: [match("r1", "Omelette", ["egg"])], almost: [], twoMissing: [] });
    renderAt("/?view=have&foods=egg");
    expect(await screen.findByText("Omelette")).toBeTruthy();
    expect(screen.getByText(/black pepper, olive oil and 3 more count as there/)).toBeTruthy();
    expect(mocks.getCookResults).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Sugar" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText(/salt, black pepper, olive oil and 2 more count as there/)).toBeTruthy();
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenCalledTimes(2));
    expect(mocks.getCookResults).toHaveBeenLastCalledWith(["egg"], "mine", undefined);
    expect(screen.getByText("Omelette")).toBeTruthy();
  });

  it("says a single food always at home counts as there", async () => {
    mocks.getStaples.mockResolvedValue({ foodIds: ["salt"], household: false });
    renderAt("/?view=have");
    expect(await screen.findByText(/salt counts as there/)).toBeTruthy();
  });

  it("leaves the staples as they were with Cancel", async () => {
    renderAt("/?view=have");
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Sugar" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveStaples).not.toHaveBeenCalled();
  });

  it("keeps the sheet open after a failed save, saves once while it is saving, and lets it close without saving then", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail!: (error: Error) => void;
    mocks.saveStaples.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    renderAt("/?view=have");
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Sugar" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    // Escape while it saves starts no second save
    await userEvent.keyboard("{Escape}");
    expect(mocks.saveStaples).toHaveBeenCalledTimes(1);
    fail(new Error("offline"));
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Done" }).getAttribute("data-pending")).not.toBe("true"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveStaples).toHaveBeenCalledTimes(1);
  });

  it("closes the staples sheet without saving when nothing changed, and tells a household it shares the list", async () => {
    mocks.getStaples.mockResolvedValue({ ...staples, household: true });
    renderAt("/?view=have");
    await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Everyone in your household shares this list/)).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveStaples).not.toHaveBeenCalled();
  });
});
