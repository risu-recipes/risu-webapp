import type { CookMatch, CookResults, SimilarRecipes } from "@risu/shared/cook";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "@/hooks/useFoodIndex";
import { i18n } from "@/i18n/i18n";
import { kitchenFoodList, makeFood } from "@/test/foodFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { forgetLibrary } from "@/utils/recipeUtils/rememberedLibrary";
import { WhatCanICook } from "./whatCanICook";

const mocks = vi.hoisted(() => ({
  getFoodNames: vi.fn(),
  getCookResults: vi.fn(),
  getCookSuggestions: vi.fn(),
  getSimilarRecipes: vi.fn(),
  getStaples: vi.fn(),
  saveStaples: vi.fn(),
  listLibrary: vi.fn(),
  user: { id: "u1" },
  toast: Object.assign(vi.fn(), { danger: vi.fn(), close: vi.fn() }),
}));

vi.mock("@heroui/react", async (original) => ({ ...(await original<typeof import("@heroui/react")>()), toast: mocks.toast }));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, isLoading: false }) }));
vi.mock("@/api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
vi.mock("@/api/library", () => ({ listLibrary: mocks.listLibrary }));
vi.mock("@/api/categories", () => ({ listCategories: () => Promise.resolve([]) }));
vi.mock("@/api/cook", () => ({
  getCookResults: mocks.getCookResults,
  getCookSuggestions: mocks.getCookSuggestions,
  getSimilarRecipes: mocks.getSimilarRecipes,
  getStaples: mocks.getStaples,
  saveStaples: mocks.saveStaples,
}));

const leo = { id: "u2", username: "leo", displayName: "Leo" };
const overview = (id: string, title: string, patch = {}) => makeOverview({ id, title, prepTime: 900, cookingTime: 0, difficulty: 1, ...patch });
const match = (id: string, title: string, missing: string[] = [], patch = {}): CookMatch => ({ recipe: overview(id, title, patch), uses: ["egg"], missing });
const found: CookResults = {
  ready: [match("r1", "Spinach omelette")],
  almost: [match("r2", "Spinach pie", ["filo-pastry"], { owner: leo })],
  twoMissing: [match("r3", "Garlic eggs", ["garlic", "vinegar"])],
  closest: [],
};
const none: CookResults = { ready: [], almost: [], twoMissing: [], closest: [] };
const close: CookResults = { ...none, closest: [match("r4", "Garlic bread", ["garlic", "flour", "butter", "sugar", "vinegar"]), match("r5", "Pie", ["flour", "butter", "sugar", "feta"]), match("r6", "Cake", ["flour", "butter", "sugar"])] };
const ramen = overview("r9", "Miso ramen", { owner: leo });
const similar: SimilarRecipes = { picked: [overview("r1", "Spinach omelette")], matches: [{ recipe: ramen, shares: ["egg", "garlic"] }, { recipe: overview("r8", "Frittata"), shares: [] }] };
const staples = { foodIds: ["salt", "black-pepper", "olive-oil"], household: false };

const picker = "/what-can-i-cook";
const renderAt = (route: string) => renderWithProviders(<WhatCanICook />, { route });
const food = (name: string) => screen.findByRole("button", { name });
/** The switch in the sheet behind the ⋯ */
const everyoneSwitch = async () => {
  await userEvent.click(screen.getByRole("button", { name: "More options" }));
  return within(await screen.findByRole("dialog")).getByRole("switch", { name: "Include recipes from Discover" }) as HTMLInputElement;
};
const closeSheet = async () => {
  await userEvent.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};
const mainButton = (name: string | RegExp) => screen.findByRole("button", { name }) as Promise<HTMLButtonElement>;

beforeEach(() => {
  resetFoodIndexCache();
  forgetLibrary();
  vi.clearAllMocks();
  mocks.getFoodNames.mockResolvedValue({ ...kitchenFoodList, foods: kitchenFoodList.foods.map((item) => ({ ...item, aisle: item.id === "spinach" ? "produce" : item.id === "feta" || item.id === "egg" ? "dairy" : "pantry" })) });
  mocks.getCookSuggestions.mockResolvedValue({ foodIds: ["egg", "spinach", "feta"] });
  mocks.getStaples.mockResolvedValue(staples);
  mocks.getCookResults.mockResolvedValue(found);
  mocks.getSimilarRecipes.mockResolvedValue(similar);
  mocks.listLibrary.mockResolvedValue({ recipes: [overview("r1", "Spinach omelette"), overview("r2", "Greek salad")], stubs: [] });
});

afterEach(async () => {
  await i18n.changeLanguage("en");
});

describe("picking what you have", () => {
  it("offers the foods in their groups, without empty groups, and says what to do", async () => {
    renderAt(picker);
    const groups = await screen.findAllByRole("toolbar");
    expect(groups.map((group) => [group.getAttribute("aria-label"), within(group).getAllByRole("button").map((chip) => chip.textContent)]).slice(-3)).toEqual([["Fruit and vegetables", ["Spinach"]], ["Eggs, meat and fish", ["Eggs"]], ["Dairy", ["Feta"]]]);
    expect(screen.getByText("Tap what is in your fridge and cupboard.")).toBeTruthy();
    expect((await mainButton("Pick an ingredient")).disabled).toBe(true);
    expect(mocks.getCookResults).not.toHaveBeenCalled();
  });

  it("counts the recipes with every tap, in the picks of the address, and announces the count", async () => {
    const { router } = renderAt(picker);
    await userEvent.click(await food("Spinach"));
    expect((await food("Spinach")).getAttribute("aria-pressed")).toBe("true");
    expect((await mainButton("Show 3 recipes")).disabled).toBe(false);
    expect(screen.getByRole("status").textContent).toBe("Show 3 recipes");
    expect(mocks.getCookResults).toHaveBeenLastCalledWith(["spinach"], "mine");
    expect(screen.getByText("1 picked.").parentElement?.textContent).toBe("1 picked.");
    await userEvent.click(await food("Eggs"));
    expect(router.state.location.search).toBe("?foods=spinach%2Cegg");
    // Back leaves the page, however many foods were tapped
    expect(router.state.historyAction).toBe("REPLACE");
    // The last count stays until the next one is there
    expect(screen.getByRole("button", { name: "Show 3 recipes" })).toBeTruthy();
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenLastCalledWith(["spinach", "egg"], "mine"));
    await userEvent.click(await food("Spinach"));
    await userEvent.click(await food("Eggs"));
    expect(await mainButton("Pick an ingredient")).toBeTruthy();
    expect(router.state.location.search).toBe("");
  });

  it("shows a spinner on the button while the recipes are counted, and keeps it usable once there is a count", async () => {
    let answer = (_: CookResults) => {};
    const later = () => mocks.getCookResults.mockImplementationOnce(() => new Promise<CookResults>((resolve) => {
      answer = resolve;
    }));
    later();
    renderAt(`${picker}?foods=egg`);
    const button = await mainButton("Show recipes");
    const spinner = () => within(button).queryByRole("status", { name: "Loading", hidden: true });
    expect(button.disabled).toBe(true);
    expect(spinner()).toBeTruthy();
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenCalledTimes(1));
    await act(async () => answer(found));
    expect(button.textContent).toBe("Show 3 recipes");
    expect(spinner()).toBeNull();
    later();
    await userEvent.click(await food("Spinach"));
    expect(spinner()).toBeTruthy();
    expect(button.disabled).toBe(false);
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenCalledTimes(2));
    await act(async () => answer(close));
    expect(spinner()).toBeNull();
  });

  it("clears the selection of the open tab from the menu, with an undo that keeps what was tapped since", async () => {
    const { router } = renderAt(`${picker}?foods=egg,feta&recipes=r1`);
    await food("Eggs");
    const clear = async () => {
      await userEvent.click(screen.getByRole("button", { name: "More options" }));
      return screen.findByRole("option", { name: "Clear selection" });
    };
    await userEvent.click(await clear());
    expect(router.state.location.search).toBe("?recipes=r1");
    expect(await mainButton("Pick an ingredient")).toBeTruthy();
    const [message, { actionProps }] = mocks.toast.mock.calls.at(-1)!;
    expect([message, actionProps["aria-label"]]).toEqual(["Selection cleared", "Undo"]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(await food("Spinach"));
    act(() => actionProps.onPress());
    expect(router.state.location.search).toBe("?foods=egg%2Cfeta%2Cspinach&recipes=r1");
  });

  it("undoes a cleared selection up to the limit, the old picks first, and not from another page", async () => {
    const ids = Array.from({ length: 20 }, (_, index) => `p${index}`);
    mocks.listLibrary.mockResolvedValue({ recipes: [...ids, "r1"].map((id) => overview(id, `Dish ${id}`)), stubs: [] });
    mocks.getSimilarRecipes.mockImplementation((picks: string[]) => Promise.resolve({ picked: picks.map((id) => overview(id, `Dish ${id}`)), matches: [] }));
    const { router, unmount } = renderAt(`${picker}?start=recipes&recipes=${ids.join(",")}`);
    await screen.findByText(/20 picked/);
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Clear selection" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await userEvent.click(await screen.findByRole("button", { name: /Dish r1/ }));
    act(() => mocks.toast.mock.calls.at(-1)![1].actionProps.onPress());
    expect(new URLSearchParams(router.state.location.search).get("recipes")).toBe(ids.join(","));
    mocks.toast.close.mockClear();
    unmount();
    expect(mocks.toast.close).toHaveBeenCalledTimes(1);
  });

  it("offers nothing to clear without picks, nor on the results", async () => {
    const { unmount } = renderAt(picker);
    await food("Eggs");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    expect((await screen.findByRole("option", { name: "Clear selection" })).getAttribute("aria-disabled")).toBe("true");
    unmount();
    renderAt(`${picker}/results?foods=egg`);
    await screen.findByText("Spinach omelette");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    await screen.findByRole("option", { name: /Pantry basics/ });
    expect(screen.queryByRole("option", { name: "Clear selection" })).toBeNull();
  });

  it("never searches into nothing", async () => {
    mocks.getCookResults.mockResolvedValue(none);
    renderAt(`${picker}?foods=egg`);
    expect((await mainButton("No recipes yet, add more")).disabled).toBe(true);
  });

  it("offers everyone's recipes when none of your own match, asking for them only then, and opens the results with them", async () => {
    mocks.getCookResults.mockImplementation((_, scope) => Promise.resolve(scope === "mine" ? none : { ...none, almost: found.almost }));
    const { router } = renderAt(picker);
    await userEvent.click(await food("Eggs"));
    const button = await mainButton("Show 1 recipe from everyone");
    expect(screen.getByRole("status").textContent).toBe("Show 1 recipe from everyone");
    expect(mocks.getCookResults.mock.calls).toEqual([[["egg"], "mine"], [["egg"], "everyone"]]);
    await userEvent.click(button);
    expect(router.state.location.search).toBe("?foods=egg&from=everyone");
    // They are there already, so nothing says that there are none meanwhile
    expect(screen.getByText("Spinach pie")).toBeTruthy();
    expect((await everyoneSwitch()).checked).toBe(true);
  });

  it("offers the closest recipes when nobody's match, and lists them with what is missing", async () => {
    mocks.getCookResults.mockImplementation((_, scope) => Promise.resolve(scope === "mine" ? close : { ...close, closest: close.closest.slice(1) }));
    const { router } = renderAt(`${picker}?foods=egg`);
    await userEvent.click(await mainButton("Show the 3 closest recipes"));
    expect(router.state.location.search).toBe("?foods=egg");
    const rows = within(screen.getByRole("list", { name: "Closest recipes" })).getAllByRole("link");
    expect(rows.map((row) => /Missing.*/.exec(row.textContent!)![0])).toEqual(["Missing: garlic, flour, butter and 2 more", "Missing: flour, butter, sugar and 1 more", "Missing: flour, butter, sugar"]);
    expect(rows[0].getAttribute("href")).toBe("/recipe/r4?have=egg");
    expect(screen.getByRole("status").textContent).toBe("No match, 3 close recipes");
    expect(screen.queryByRole("button", { name: /everyone/ })).toBeNull();
    expect(screen.queryByText("No recipes for these ingredients")).toBeNull();
  });

  it("opens everyone's closest when only they have some", async () => {
    mocks.getCookResults.mockImplementation((_, scope) => Promise.resolve(scope === "mine" ? none : { ...none, closest: close.closest.slice(0, 1) }));
    const { router } = renderAt(`${picker}?foods=egg`);
    await userEvent.click(await mainButton("Show the closest recipe"));
    expect(router.state.location.search).toBe("?foods=egg&from=everyone");
    expect(screen.getByRole("list", { name: "Closest recipes" })).toBeTruthy();
  });

  it("says when no more foods can be picked, and still lets one go; ids the food list does not have take no place", async () => {
    const ids = Array.from({ length: 49 }, (_, index) => `extra-${index}`);
    mocks.getFoodNames.mockResolvedValue({ ...kitchenFoodList, foods: [...kitchenFoodList.foods, ...ids.map((id) => makeFood(id, id))] });
    const { router } = renderAt(`${picker}?foods=no-such-food,${ids.join(",")}`);
    await userEvent.click(await food("Eggs"));
    expect(router.state.location.search).toBe(`?${new URLSearchParams({ foods: [...ids, "egg"].join(",") })}`);
    expect(screen.getByText("50 picked.")).toBeTruthy();
    await userEvent.click(await food("Feta"));
    expect(mocks.toast).toHaveBeenCalledExactlyOnceWith("You can pick up to 50 ingredients.");
    expect((await food("Feta")).getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(await food("Eggs"));
    await userEvent.click(await food("Feta"));
    expect((await food("Feta")).getAttribute("aria-pressed")).toBe("true");
  });

  it("puts a food found through the search into its group and leaves it there when it is tapped away", async () => {
    const { router } = renderAt(picker);
    const field = await screen.findByRole("combobox", { name: "Search ingredients" });
    await userEvent.type(field, "garl");
    await userEvent.click(await screen.findByRole("option", { name: "Garlic" }));
    expect((field as HTMLInputElement).value).toBe("");
    expect(router.state.location.search).toBe("?foods=garlic");
    const cupboard = screen.getByRole("toolbar", { name: "Cupboard" });
    const garlic = within(cupboard).getByRole("button", { name: "Garlic" });
    expect(garlic.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(garlic);
    expect(within(cupboard).getByRole("button", { name: "Garlic" }).getAttribute("aria-pressed")).toBe("false");
    expect(router.state.location.search).toBe("");
  });

  it("adds the first food found with Enter", async () => {
    const { router } = renderAt(picker);
    await userEvent.type(await screen.findByRole("combobox", { name: "Search ingredients" }), "garl");
    await screen.findByRole("option", { name: "Garlic" });
    await userEvent.keyboard("{Enter}");
    expect(router.state.location.search).toBe("?foods=garlic");
  });

  it("still finds foods when the ones to tap cannot be loaded, and offers to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getCookSuggestions.mockRejectedValueOnce(new Error("offline"));
    renderAt(picker);
    expect(await screen.findByText(/You can still search for them/)).toBeTruthy();
    expect(screen.getByRole("combobox", { name: "Search ingredients" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await food("Eggs")).toBeTruthy();
  });

  it("opens the results when the count failed, which say so and offer to try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getCookResults.mockRejectedValue(new Error("offline"));
    renderAt(`${picker}?foods=egg`);
    const button = await mainButton("Show recipes");
    await waitFor(() => expect(button.disabled).toBe(false));
    await userEvent.click(button);
    expect(await screen.findByText("The recipes could not be loaded.")).toBeTruthy();
    mocks.getCookResults.mockResolvedValue(found);
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Spinach pie")).toBeTruthy();
  });

  it("shows whole German texts", async () => {
    await i18n.changeLanguage("de");
    renderAt(`${picker}?foods=egg`);
    expect(await mainButton("3 Rezepte anzeigen")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Was kann ich kochen?" })).toBeTruthy();
    expect(screen.getByText("1 gewählt.")).toBeTruthy();
  });
});

describe("the pantry basics", () => {
  const openBasics = async () => {
    await screen.findAllByRole("toolbar");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    await userEvent.click(await screen.findByRole("option", { name: /^Pantry basics/ }));
    return screen.findByRole("dialog", { name: "Pantry basics" });
  };

  it("open from the ⋯ in place of its sheet; a change counts the recipes again", async () => {
    mocks.saveStaples.mockImplementation((foodIds: string[]) => Promise.resolve({ foodIds, household: false }));
    renderAt(`${picker}?foods=egg`);
    await mainButton("Show 3 recipes");
    const dialog = await openBasics();
    expect(within(dialog).getByText("These count as available in every search.")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Olive oil" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Garlic" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    expect(mocks.saveStaples).toHaveBeenCalledWith(["salt", "black-pepper", "garlic"]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // The foods offered leave them out, and the recipes count them as there
    await waitFor(() => expect(mocks.getCookSuggestions).toHaveBeenCalledTimes(2));
    expect(mocks.getCookResults).toHaveBeenCalledTimes(2);
  });

  it("say in the menu what is in them", async () => {
    mocks.getStaples.mockResolvedValue({ foodIds: ["salt", "black-pepper", "olive-oil", "butter", "flour", "sugar"], household: false });
    renderAt(picker);
    await screen.findAllByRole("toolbar");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    const row = await screen.findByRole("option", { name: /^Pantry basics/ });
    expect(within(row).getByText("Salt, black pepper, olive oil and 3 more")).toBeTruthy();
  });

  it("name them all in the menu while they are few, and say when there are none", async () => {
    const view = renderAt(picker);
    await screen.findAllByRole("toolbar");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    expect(await screen.findByText("Salt, black pepper and olive oil")).toBeTruthy();
    view.unmount();
    mocks.getStaples.mockResolvedValue({ foodIds: [], household: false });
    renderAt(picker);
    await screen.findAllByRole("toolbar");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    expect(await screen.findByText("No foods yet.")).toBeTruthy();
  });

  it("stay as they were with Cancel", async () => {
    renderAt(`${picker}?foods=egg`);
    const dialog = await openBasics();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Salt" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveStaples).not.toHaveBeenCalled();
  });

  it("keep the sheet open after a failed save, save once while saving, and let it close without saving then", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let fail!: (error: Error) => void;
    mocks.saveStaples.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    renderAt(`${picker}?foods=egg`);
    const dialog = await openBasics();
    await userEvent.click(within(dialog).getByRole("button", { name: "Remove Salt" }));
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    // Escape while it saves starts no second save
    await userEvent.keyboard("{Escape}");
    expect(mocks.saveStaples).toHaveBeenCalledTimes(1);
    fail(new Error("offline"));
    await waitFor(() => expect(within(screen.getByRole("dialog")).getByRole("button", { name: "Done" }).getAttribute("data-pending")).not.toBe("true"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveStaples).toHaveBeenCalledTimes(1);
  });

  it("tell a household that it shares the list, and save nothing when nothing changed", async () => {
    mocks.getStaples.mockResolvedValue({ ...staples, household: true });
    renderAt(`${picker}?foods=egg`);
    const dialog = await openBasics();
    expect(within(dialog).getByText("These count as available in every search, for everyone in your household.")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("button", { name: "Done" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.saveStaples).not.toHaveBeenCalled();
  });

  it("say when they could not be loaded, and try again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getStaples.mockRejectedValueOnce(new Error("offline"));
    renderAt(picker);
    await screen.findAllByRole("toolbar");
    await userEvent.click(screen.getByRole("button", { name: "More options" }));
    await userEvent.click(await screen.findByRole("option", { name: /^Pantry basics/ }));
    expect(mocks.toast.danger).toHaveBeenCalledWith("Your pantry basics could not be loaded.");
    expect(mocks.getStaples).toHaveBeenCalledTimes(2);
  });
});

describe("the recipes for what you have", () => {
  it("open with the count's own data: ready first, then what misses one and two foods, linked with the foods", async () => {
    const { router } = renderAt(`${picker}?foods=egg,feta`);
    await userEvent.click(await mainButton("Show 3 recipes"));
    expect(router.state.location.pathname).toBe("/what-can-i-cook/results");
    expect(mocks.getCookResults).toHaveBeenCalledTimes(1);
    const ready = within(screen.getByRole("list", { name: "Ready to cook" })).getByRole("link");
    expect(ready.textContent).toBe("Spinach omelette15 min · EasyYou have everything");
    expect(ready.getAttribute("href")).toBe("/recipe/r1?have=egg%2Cfeta");
    expect(within(screen.getByRole("list", { name: "Almost there" })).getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Spinach pie15 min · Easy · by LeoMissing: filo pastry",
      "Garlic eggs15 min · EasyMissing: garlic, vinegar",
    ]);
  });

  it("go back to the picks with Change, as with back, and keep the recipes from Discover included", async () => {
    const { router } = renderAt(`${picker}?foods=egg,feta`);
    await userEvent.click(await mainButton("Show 3 recipes"));
    const toggle = await everyoneSwitch();
    expect(toggle.checked).toBe(false);
    await userEvent.click(toggle);
    expect(router.state.location.search).toBe("?foods=egg%2Cfeta&from=everyone");
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenLastCalledWith(["egg", "feta"], "everyone"));
    await closeSheet();
    await userEvent.click(screen.getByRole("button", { name: /^Eggs, feta.*Change$/ }));
    // In the address of the picker's own entry too, so a reload keeps it
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe(`${picker}?foods=egg%2Cfeta&from=everyone`));
    expect((await food("Eggs")).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(await food("Spinach"));
    expect(router.state.location.search).toBe("?foods=egg%2Cfeta%2Cspinach&from=everyone");
    await waitFor(() => expect(mocks.getCookResults).toHaveBeenLastCalledWith(["egg", "feta", "spinach"], "everyone"));
    // Forward from the picker, the results follow a change made there
    await userEvent.click(await everyoneSwitch());
    await waitFor(() => expect(router.state.location.search).toBe("?foods=egg%2Cfeta%2Cspinach"));
    await act(() => router.navigate(1));
    await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe(`${picker}/results?foods=egg%2Cfeta`));
  });

  it("keep it with Change also when they were opened from a link", async () => {
    const { router } = renderAt(`${picker}/results?foods=egg&from=everyone`);
    await userEvent.click(await screen.findByRole("button", { name: /Change$/ }));
    expect(router.state.location.search).toBe("?foods=egg&from=everyone");
    await mainButton("Show 3 recipes");
    expect(mocks.getCookResults.mock.calls.every(([, scope]) => scope === "everyone")).toBe(true);
  });

  it("point to everyone's recipes when none of your own match", async () => {
    mocks.getCookResults.mockImplementation((_, scope) => Promise.resolve(scope === "mine" ? none : found));
    const { router } = renderAt(`${picker}/results?foods=egg`);
    expect(await screen.findByText("None of yours or your household's match, but others have some.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Show 3 recipes from everyone" }));
    expect(router.state.location.search).toBe("?foods=egg&from=everyone");
    expect(await screen.findByText("Spinach omelette")).toBeTruthy();
  });

  it("list the closest ones below a few matches, which alone count", async () => {
    mocks.getCookResults.mockResolvedValue({ ...found, closest: close.closest });
    renderAt(`${picker}?foods=egg`);
    await userEvent.click(await mainButton("Show 3 recipes"));
    expect(screen.getAllByRole("list").map((list) => document.getElementById(list.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["Ready to cook", "Almost there", "Closest recipes"]);
    expect(screen.getByRole("status").textContent).toBe("3 recipes");
  });

  it("point to everyone's matches first and list your own closest below", async () => {
    mocks.getCookResults.mockImplementation((_, scope) => Promise.resolve(scope === "mine" ? close : found));
    renderAt(`${picker}/results?foods=egg`);
    const pointer = await screen.findByRole("button", { name: "Show 3 recipes from everyone" });
    const list = screen.getByRole("list", { name: "Closest recipes" });
    expect(pointer.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(pointer);
    expect(await screen.findByRole("list", { name: "Ready to cook" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Closest recipes" })).toBeNull();
  });

  it("announce how many there are, also after changing whose", async () => {
    mocks.getCookResults.mockImplementation((_, scope) => Promise.resolve(scope === "mine" ? found : none));
    renderAt(`${picker}/results?foods=egg`);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("3 recipes"));
    await userEvent.click(await everyoneSwitch());
    await closeSheet();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("No recipes for these ingredients"));
  });

  it("opened from a link, lead to the picker with the picks", async () => {
    const { router } = renderAt(`${picker}/results?foods=egg`);
    await userEvent.click(await screen.findByRole("button", { name: /Change$/ }));
    expect(router.state.location.pathname + router.state.location.search).toBe(`${picker}?foods=egg`);
  });

  it("without picks are the picker, also when none of the foods exist", async () => {
    for (const query of ["", "?foods=no-such-food"]) {
      const { router, unmount } = renderAt(`${picker}/results${query}`);
      await waitFor(() => expect(router.state.location.pathname).toBe(picker));
      expect(await screen.findByText("Tap what is in your fridge and cupboard.")).toBeTruthy();
      expect(await mainButton("Pick an ingredient")).toBeTruthy();
      unmount();
    }
  });

  it("show loading rows, then an empty state when nothing matches", async () => {
    let answer!: (results: CookResults) => void;
    mocks.getCookResults.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderAt(`${picker}/results?foods=egg`);
    expect(await screen.findByRole("status", { name: "Loading" })).toBeTruthy();
    await act(async () => answer(none));
    expect(await screen.findByRole("heading", { name: "No recipes for these ingredients" })).toBeTruthy();
  });
});

describe("something like recipes you know", () => {
  it("keeps the picks of both tabs and whose recipes count, and starts with your own", async () => {
    const { router } = renderAt(`${picker}?foods=egg`);
    await userEvent.click(await screen.findByRole("radio", { name: "Something like…" }));
    expect(router.state.location.search).toBe("?start=recipes&foods=egg");
    expect(screen.getByText("Tap a recipe to find more like it.")).toBeTruthy();
    expect((await mainButton("Pick a recipe")).disabled).toBe(true);
    const tile = await screen.findByRole("button", { name: "Spinach omelette" });
    await userEvent.click(tile);
    expect(tile.getAttribute("aria-pressed")).toBe("true");
    expect(router.state.location.search).toBe("?start=recipes&foods=egg&recipes=r1");
    expect(await mainButton("Show 2 similar recipes")).toBeTruthy();
    expect(mocks.getSimilarRecipes).toHaveBeenLastCalledWith(["r1"], { scope: "mine" });
    await userEvent.click(await everyoneSwitch());
    await closeSheet();
    await waitFor(() => expect(mocks.getSimilarRecipes).toHaveBeenLastCalledWith(["r1"], { scope: "everyone" }));
    await userEvent.click(screen.getByRole("radio", { name: "With what I have" }));
    expect(router.state.location.search).toBe("?foods=egg&recipes=r1&from=everyone");
    await userEvent.click(screen.getByRole("radio", { name: "Something like…" }));
    expect(screen.getByText(/Matched by/).textContent).toBe("1 picked. Matched by ingredients, style and time.");
  });

  it("searches the library", async () => {
    const { router } = renderAt(`${picker}?start=recipes`);
    await screen.findByRole("button", { name: "Greek salad" });
    await userEvent.type(screen.getByRole("searchbox", { name: "Search your recipes" }), "omel");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Greek salad" })).toBeNull());
    expect(router.state.location.search).toBe("?start=recipes&q=omel");
    expect(screen.getByRole("button", { name: "Spinach omelette" })).toBeTruthy();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search your recipes" }), "zzz");
    expect(await screen.findByText("No recipes match \"omelzzz\".")).toBeTruthy();
  });

  it("lists the similar recipes with what they share", async () => {
    renderAt(`${picker}/results?start=recipes&recipes=r1,r2`);
    const list = await screen.findByRole("list", { name: "Similar recipes" });
    expect(within(list).getAllByRole("link").map((link) => [link.getAttribute("href"), link.textContent])).toEqual([
      ["/recipe/r9", "Miso ramen15 min · Easy · by LeoShares eggs, garlic"],
      ["/recipe/r8", "Frittata15 min · EasySame kind of dish"],
    ]);
    expect(screen.getByRole("button", { name: /Change$/ }).textContent).toBe("Like Spinach omeletteChange");
  });

  it("shows a picked recipe that is not in the library before it, so it can be taken away", async () => {
    mocks.getSimilarRecipes.mockResolvedValue({ picked: [ramen], matches: similar.matches.slice(1) });
    renderAt(`${picker}?start=recipes&recipes=r9`);
    await screen.findByRole("button", { name: "Miso ramen" });
    const tiles = within(screen.getByRole("region", { name: "Pick one or more you like" })).getAllByRole("button");
    expect(tiles.map((tile) => tile.getAttribute("aria-label"))).toEqual(["Miso ramen", "Spinach omelette", "Greek salad"]);
  });

  it("keeps the tile of someone else's recipe when it is tapped away, also after a look at the other tab", async () => {
    mocks.getSimilarRecipes.mockResolvedValue({ picked: [ramen], matches: [] });
    renderAt(`${picker}?start=recipes&recipes=r9`);
    await userEvent.click(await screen.findByRole("button", { name: "Miso ramen" }));
    expect(screen.getByRole("button", { name: "Miso ramen" }).getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(screen.getByRole("radio", { name: "With what I have" }));
    await userEvent.click(screen.getByRole("radio", { name: "Something like…" }));
    await userEvent.click(await screen.findByRole("button", { name: "Miso ramen" }));
    expect(screen.getByRole("button", { name: "Miso ramen" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps it while a later search fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getSimilarRecipes.mockResolvedValueOnce({ picked: [ramen], matches: [] }).mockRejectedValue(new Error("offline"));
    renderAt(`${picker}?start=recipes&recipes=r9&from=everyone`);
    await screen.findByRole("button", { name: "Miso ramen" });
    await userEvent.click(screen.getByRole("button", { name: "Greek salad" }));
    await waitFor(async () => expect((await mainButton("Show similar recipes")).disabled).toBe(false));
    expect(screen.getByRole("button", { name: "Miso ramen" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("starts with picked recipes that would be out of sight, and moves nothing while tapping", async () => {
    const library = Array.from({ length: 12 }, (_, index) => overview(`l${index}`, `Recipe ${index}`));
    mocks.listLibrary.mockResolvedValue({ recipes: library, stubs: [] });
    mocks.getSimilarRecipes.mockImplementation((ids: string[]) => Promise.resolve({ picked: library.filter(({ id }) => ids.includes(id)), matches: [] }));
    renderAt(`${picker}?start=recipes&recipes=l11`);
    const order = () => within(screen.getByRole("region", { name: "Pick one or more you like" })).getAllByRole("button").map((tile) => tile.getAttribute("aria-label"));
    await screen.findByRole("button", { name: "Recipe 11" });
    const before = order();
    expect(before.slice(0, 2)).toEqual(["Recipe 11", "Recipe 0"]);
    await userEvent.click(screen.getByRole("button", { name: "Recipe 10" }));
    await userEvent.click(screen.getByRole("button", { name: "Recipe 11" }));
    expect(await screen.findByText("1 picked.")).toBeTruthy();
    expect(order()).toEqual(before);
  });

  it("does not count recipes that are gone, at no moment, and drops them with the next tap", async () => {
    mocks.getSimilarRecipes.mockImplementation((ids: string[]) => Promise.resolve({ ...similar, picked: [overview("r1", "Spinach omelette"), overview("r2", "Greek salad")].filter(({ id }) => ids.includes(id)) }));
    const { router, container } = renderAt(`${picker}?start=recipes&recipes=gone-1,r1,gone-2`);
    const captions = new Set<string>();
    const observer = new MutationObserver(() => captions.add(/\d+ picked/.exec(container.textContent ?? "")?.[0] ?? ""));
    observer.observe(container, { childList: true, subtree: true, characterData: true });
    expect(await screen.findByText("1 picked.")).toBeTruthy();
    await userEvent.click(await screen.findByRole("button", { name: "Greek salad" }));
    expect(router.state.location.search).toBe("?start=recipes&recipes=r1%2Cr2");
    await waitFor(() => expect(mocks.getSimilarRecipes).toHaveBeenLastCalledWith(["r1", "r2"], { scope: "mine" }));
    await mainButton("Show 2 similar recipes");
    observer.disconnect();
    captions.delete("");
    expect([...captions]).toEqual(["1 picked", "2 picked"]);
  });

  it("says when no more recipes can be picked", async () => {
    const library = Array.from({ length: 21 }, (_, index) => overview(`l${index}`, `Recipe ${index}`));
    mocks.listLibrary.mockResolvedValue({ recipes: library, stubs: [] });
    mocks.getSimilarRecipes.mockImplementation((ids: string[]) => Promise.resolve({ picked: library.filter(({ id }) => ids.includes(id)), matches: [] }));
    const { router } = renderAt(`${picker}?start=recipes&recipes=${library.slice(0, 20).map(({ id }) => id).join(",")}`);
    await screen.findByText("20 picked.");
    const before = router.state.location.search;
    await userEvent.click(await screen.findByRole("button", { name: "Recipe 20" }));
    expect(mocks.toast).toHaveBeenCalledExactlyOnceWith("You can pick up to 20 recipes.");
    expect(router.state.location.search).toBe(before);
    expect(screen.getByText("20 picked.")).toBeTruthy();
  });

  it("goes to the picker when every recipe of the address is gone", async () => {
    mocks.getSimilarRecipes.mockResolvedValue({ picked: [], matches: [] });
    const { router } = renderAt(`${picker}/results?start=recipes&recipes=gone`);
    await waitFor(() => expect(router.state.location.pathname).toBe(picker));
    expect(await screen.findByText("Tap a recipe to find more like it.")).toBeTruthy();
    expect(await mainButton("Pick a recipe")).toBeTruthy();
  });

  it("offers everyone's when nothing in the library is similar", async () => {
    mocks.getSimilarRecipes.mockImplementation((_, { scope }: { scope: string }) => Promise.resolve(scope === "mine" ? { ...similar, matches: [] } : similar));
    renderAt(`${picker}?start=recipes&recipes=r1`);
    await userEvent.click(await mainButton("Show 2 similar from everyone"));
    expect(screen.getByRole("list", { name: "Similar recipes" })).toBeTruthy();
  });

  it("offers to try again when the library cannot be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.listLibrary.mockRejectedValueOnce(new Error("offline"));
    renderAt(`${picker}?start=recipes`);
    expect(await screen.findByText("Your recipes could not be loaded.")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Greek salad" })).toBeTruthy();
  });
});
