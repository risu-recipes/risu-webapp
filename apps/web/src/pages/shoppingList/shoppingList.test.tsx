import type { ShoppingFood, ShoppingItem, ShoppingList as ShoppingListData } from "@risu/shared/shopping";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ShoppingList } from "./shoppingList";

const mocks = vi.hoisted(() => ({
  auth: {} as { user: { id: string; units: string } | null; isLoading: boolean },
  state: {} as Record<string, unknown>,
  toast: Object.assign(vi.fn(() => "t1"), { close: vi.fn() }),
}));

/** The foods the server attaches to the items */
const onion: ShoppingFood = { id: "onion", aisle: "produce", names: { en: { name: "Onion", plural: "Onions" }, de: { name: "Zwiebel", plural: "Zwiebeln" } } };
const redOnion: ShoppingFood = { id: "red-onion", aisle: "produce", names: { en: { name: "Red onion", plural: "Red onions" }, de: { name: "Rote Zwiebel", plural: "Rote Zwiebeln" } } };
const milk: ShoppingFood = { id: "milk", aisle: "dairy", names: { en: { name: "Milk", plural: "Milk" }, de: { name: "Milch", plural: "Milch" } } };

vi.mock("../../contexts/authContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("../../contexts/shoppingListContext", () => ({ useShoppingList: () => mocks.state }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const item = (id: string, name: string, patch: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id,
  listRecipeId: "g1",
  ingredientId: null,
  name,
  amount: 100,
  unit: "g",
  scales: true,
  checked: false,
  position: 0,
  food: null,
  ...patch,
});

const group = (id: string, title: string, items: ShoppingItem[]) => ({
  id,
  recipeId: `r-${id}`,
  recipeTitle: title,
  amountMultiplier: 2,
  amountsTo: { amount: 2, unit: "servings" },
  position: 0,
  addedAt: "",
  partial: false,
  items,
});

function makeList(patch: Partial<ShoppingListData> = {}): ShoppingListData {
  return {
    id: "l",
    version: 1,
    household: null,
    recipes: [
      group("g1", "Cake", [item("a", "Flour"), item("b", "Sugar", { checked: true, amount: 50 })]),
      group("g2", "Bread", [item("c", "Flour", { listRecipeId: "g2", amount: 300 })]),
    ],
    manual: [item("m1", "Milk", { listRecipeId: null, amount: 2, unit: "l" })],
    ...patch,
  };
}

function setState(list: ShoppingListData | null) {
  mocks.state = {
    list,
    isLoading: false,
    isError: false,
    retry: vi.fn(),
    toggleItems: vi.fn().mockResolvedValue(true),
    addItem: vi.fn().mockResolvedValue(true),
    setServings: vi.fn().mockResolvedValue(true),
    removeRecipe: vi.fn().mockResolvedValue({ recipes: [group("g1", "Cake", [])], items: [] }),
    removeItem: vi.fn().mockResolvedValue({ recipes: [], items: [item("m1", "Milk")] }),
    clearChecked: vi.fn().mockResolvedValue({ recipes: [], items: [item("b", "Sugar")] }),
    clearAll: vi.fn().mockResolvedValue({ recipes: [group("g1", "Cake", [])], items: [item("m1", "Milk")] }),
    editItem: vi.fn().mockResolvedValue(true),
    restore: vi.fn().mockResolvedValue(true),
  };
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <ShoppingList />
    </MemoryRouter>
  );

describe("shopping list page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.auth = { user: { id: "u1", units: "original" }, isLoading: false };
    setState(makeList());
  });

  it("shows placeholder groups while the list loads", () => {
    mocks.state = { ...mocks.state, list: null, isLoading: true };
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("asks visitors to log in", () => {
    mocks.auth = { user: null, isLoading: false };
    renderPage();
    expect(screen.getByRole("link", { name: "Log in" })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("shows the manual items, a group per recipe with scaled amounts, and the cart", () => {
    renderPage();
    expect(screen.getByText("Other items")).toBeTruthy();
    expect(screen.getByText("2 l")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Cake" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Bread" })).toBeTruthy();
    expect(screen.getByText("200 g")).toBeTruthy();
    expect(screen.getByText("600 g")).toBeTruthy();
    expect(screen.getByRole("button", { name: "In the cart" }).getAttribute("aria-expanded")).toBe("false");
    expect(within(screen.getByRole("link", { name: "Cake" }).parentElement as HTMLElement).getByText("4 servings")).toBeTruthy();
  });

  const openItem = async (name: string) => {
    await userEvent.click(screen.getByRole("button", { name: `Options for ${name}` }));
    return within(await screen.findByRole("dialog", { name: "Edit item" }));
  };

  const openGroup = async (title: string) => {
    await userEvent.click(screen.getByRole("button", { name: `${title} options` }));
    return within(await screen.findByRole("dialog", { name: title }));
  };

  it("edits a manual item in a sheet with the text it was added with", async () => {
    renderPage();
    const sheet = await openItem("Milk");
    const field = sheet.getByRole("textbox", { name: "Item" });
    expect((field as HTMLInputElement).value).toBe("2 l Milk");
    await userEvent.clear(field);
    await userEvent.type(field, "3 l oat milk");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    expect(mocks.state.editItem).toHaveBeenCalledWith("m1", { name: "oat milk", amount: 3, unit: "l" });
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("closes the sheet without saving when nothing changed or it is cancelled", async () => {
    renderPage();
    await userEvent.click((await openItem("Milk")).getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const sheet = await openItem("Milk");
    await userEvent.type(sheet.getByRole("textbox", { name: "Item" }), "x");
    await userEvent.click(sheet.getByRole("button", { name: "Cancel" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(mocks.state.editItem).not.toHaveBeenCalled();
  });

  it("keeps the sheet open when saving failed", async () => {
    (mocks.state.editItem as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    renderPage();
    const sheet = await openItem("Milk");
    await userEvent.type(sheet.getByRole("textbox", { name: "Item" }), "x");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    expect(mocks.state.editItem).toHaveBeenCalled();
    expect(sheet.getByRole("textbox", { name: "Item" })).toBeTruthy();
  });

  it("ticks an own item by tapping it anywhere, and opens its sheet only from the ⋯", async () => {
    renderPage();
    await userEvent.click(screen.getByText("Milk"));
    expect(mocks.state.toggleItems).toHaveBeenCalledWith(["m1"], true);
    expect(screen.queryByRole("dialog")).toBeNull();
    // Two stops for the keyboard: the box, then the ⋯
    screen.getByRole("checkbox", { name: "Milk 2 l" }).focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Options for Milk" }));
  });

  it("keeps the sheet of an item and what is typed in it when somebody else ticks the item", async () => {
    const { rerender } = renderPage();
    const sheet = await openItem("Milk");
    await userEvent.type(sheet.getByRole("textbox", { name: "Item" }), "!");
    const { editItem } = mocks.state;
    setState(makeList({ manual: [item("m1", "Milk", { listRecipeId: null, amount: 2, unit: "l", checked: true })] }));
    mocks.state.editItem = editItem;
    rerender(<MemoryRouter><ShoppingList /></MemoryRouter>);
    expect(screen.queryByText("Other items")).toBeNull();
    expect((sheet.getByRole("textbox", { name: "Item" }) as HTMLInputElement).value).toBe("2 l Milk!");
    await userEvent.click(sheet.getByRole("button", { name: "Save" }));
    expect(editItem).toHaveBeenCalledWith("m1", { name: "Milk!", amount: 2, unit: "l" });
  });

  it("keeps the sheet of a recipe when its last open item is ticked elsewhere", async () => {
    const { rerender } = renderPage();
    await openGroup("Bread");
    setState(makeList({ recipes: [group("g1", "Cake", [item("a", "Flour")]), group("g2", "Bread", [item("c", "Flour", { listRecipeId: "g2", checked: true })])] }));
    rerender(<MemoryRouter><ShoppingList /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: "Bread options" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Bread" })).toBeTruthy();
  });

  it("clears the whole list from the menu and offers to undo it", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "List options" }));
    await userEvent.click(await screen.findByRole("option", { name: "Clear list" }));
    expect(mocks.state.clearAll).toHaveBeenCalled();
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Cleared the shopping list", expect.anything()));
  });

  it("has no list menu when the list is empty", () => {
    setState(makeList({ recipes: [], manual: [] }));
    renderPage();
    expect(screen.queryByRole("button", { name: "List options" })).toBeNull();
  });

  it("names the household list", () => {
    setState(makeList({ household: { id: "h", name: "Home" } }));
    renderPage();
    expect(screen.getByRole("heading", { name: "Home shopping list" })).toBeTruthy();
  });

  it("shows the empty state with the input", () => {
    setState(makeList({ recipes: [], manual: [] }));
    renderPage();
    expect(screen.getByText(/Your shopping list is empty/)).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Add an item" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Merged" })).toBeNull();
  });

  it("switches to the merged view, adding up the same ingredient, and remembers it", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("radio", { name: "Merged" }));
    expect(await screen.findByText("from Cake, Bread")).toBeTruthy();
    expect(screen.getByText("800 g")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Cake" })).toBeNull();
    expect(localStorage.getItem("shoppingMode")).toBe("merged");
  });

  it("checks all items of a merged line at once", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("radio", { name: "Merged" }));
    await userEvent.click(await screen.findByText("Flour"));
    expect(mocks.state.toggleItems).toHaveBeenCalledWith(["a", "c"], true);
  });

  describe("merged view", () => {
    const list = () =>
      makeList({
        recipes: [
          group("g1", "Green curry", [item("a", "onions", { amount: 2, unit: "", food: onion }), item("b", "red onion, sliced", { amount: 1, unit: "", food: redOnion }), item("c", "milk", { amount: 100, unit: "ml", food: milk })]),
          group("g2", "Chili", [item("d", "Onion, diced", { listRecipeId: "g2", amount: 1, unit: "", food: onion }), item("e", "Ras el hanout", { listRecipeId: "g2", amount: 1, unit: "tsp" }), item("f", "Zwiebel", { listRecipeId: "g2", amount: 1, unit: "", checked: true, food: onion })]),
        ],
        manual: [item("m1", "Toilet paper", { listRecipeId: null, amount: 1, unit: "pack" }), item("m2", "Milk", { listRecipeId: null, amount: 2, unit: "l", food: milk })],
      });

    beforeEach(() => {
      localStorage.setItem("shoppingMode", "merged");
      setState(list());
    });

    const sectionOf = (name: string) => screen.getByRole("region", { name });

    it("groups the lines by aisle in the order of the shop", async () => {
      renderPage();
      await screen.findByRole("heading", { name: "Produce" });
      expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Produce", "Dairy & eggs", "Other"]);
      expect(within(sectionOf("Produce")).getAllByRole("checkbox")).toHaveLength(2);
      expect(within(sectionOf("Other")).getByRole("checkbox", { name: /^Ras el hanout/ })).toBeTruthy();
      expect(within(sectionOf("Other")).getByRole("checkbox", { name: "Toilet paper 1 pack" })).toBeTruthy();
      expect(screen.queryByText("Other items")).toBeNull();
    });

    it("names a line after its food, with the recipes it comes from", async () => {
      renderPage();
      const produce = await screen.findByRole("region", { name: "Produce" });
      const onions = within(produce).getByRole("checkbox", { name: /^Onions/ }).closest("label") as HTMLElement;
      // 2 + 1 onions, twice the servings
      expect(within(onions).getByText("6")).toBeTruthy();
      expect(within(onions).getByText("from Green curry, Chili")).toBeTruthy();
      expect(within(produce).getByText("from Green curry")).toBeTruthy();
      expect(within(produce).getByText("Red onions")).toBeTruthy();
    });

    it("checks every item behind a merged line", async () => {
      renderPage();
      await userEvent.click(within(await screen.findByRole("region", { name: "Produce" })).getByText("Onions"));
      expect(mocks.state.toggleItems).toHaveBeenCalledWith(["a", "d"], true);
    });

    it("keeps the checked items in the cart, by food", async () => {
      renderPage();
      await screen.findByRole("heading", { name: "Produce" });
      const fold = screen.getByRole("button", { name: "In the cart" });
      await userEvent.click(fold);
      // Zwiebel, once, twice the servings
      const cart = fold.closest("section") as HTMLElement;
      await userEvent.click(within(cart).getByText("Onions"));
      expect(mocks.state.toggleItems).toHaveBeenCalledWith(["f"], false);
    });

    it("puts manual items where their food is, under their own name, to edit and delete there", async () => {
      renderPage();
      const dairy = await screen.findByRole("region", { name: "Dairy & eggs" });
      expect(within(dairy).getByText("2 l")).toBeTruthy();
      await userEvent.click(within(dairy).getByRole("button", { name: "Options for Milk" }));
      const field = await screen.findByRole("textbox", { name: "Item" });
      await userEvent.clear(field);
      await userEvent.type(field, "3 l Milk");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      expect(mocks.state.editItem).toHaveBeenCalledWith("m2", { name: "Milk", amount: 3, unit: "l" });
      await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await userEvent.click(within(sectionOf("Other")).getByRole("button", { name: "Options for Toilet paper" }));
      await userEvent.click(await screen.findByRole("option", { name: "Remove from list" }));
      expect(mocks.state.removeItem).toHaveBeenCalledWith("m1");
    });

    it("keeps the manual items in their own group while there is no recipe to merge", () => {
      setState(makeList({ recipes: [] }));
      renderPage();
      expect(screen.getByText("Other items")).toBeTruthy();
      expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    });

    it("merges items without a food by their name under Other", async () => {
      setState(makeList({ recipes: [group("g1", "Cake", [item("a", "Mystery spice", { unit: "tsp", amount: 1 })]), group("g2", "Bread", [item("b", "mystery  spice", { listRecipeId: "g2", unit: "tsp", amount: 1 })])], manual: [] }));
      renderPage();
      expect(await screen.findByRole("heading", { name: "Other" })).toBeTruthy();
      expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
      expect(within(sectionOf("Other")).getAllByRole("checkbox")).toHaveLength(1);
    });
  });

  it("changes the servings of a recipe through the multiplier, in the sheet of the recipe", async () => {
    renderPage();
    const sheet = await openGroup("Cake");
    expect(sheet.queryByText("servings")).toBeNull();
    await userEvent.click(sheet.getByRole("button", { name: /Increase/ }));
    expect(mocks.state.setServings).toHaveBeenCalledWith("g1", 2.5);
  });

  it("names what a recipe makes when it is not servings", async () => {
    const list = makeList();
    list.recipes[0] = { ...list.recipes[0]!, amountsTo: { amount: 6, unit: "cookies" } };
    setState(list);
    renderPage();
    expect(screen.getByText("12 cookies")).toBeTruthy();
    expect((await openGroup("Cake")).getByText("cookies")).toBeTruthy();
  });

  it("shows a factor (x1, x2) for a recipe that does not say what it makes", async () => {
    const list = makeList();
    list.recipes[0] = { ...list.recipes[0]!, amountMultiplier: 1, amountsTo: { amount: 0, unit: "" } };
    setState(list);
    renderPage();
    expect(screen.getByText("×1")).toBeTruthy();
    const sheet = await openGroup("Cake");
    expect((sheet.getByRole("textbox", { name: "Amount" }) as HTMLInputElement).value).toBe("1");
    await userEvent.click(sheet.getByRole("button", { name: /Increase/ }));
    expect(mocks.state.setServings).toHaveBeenCalledWith("g1", 1.5);
    await userEvent.click(sheet.getByRole("button", { name: /Decrease/ }));
    expect(mocks.state.setServings).toHaveBeenCalledWith("g1", 0.5);
  });

  it("checks and unchecks an item", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "In the cart" }));
    await userEvent.click(screen.getByText("Sugar"));
    expect(mocks.state.toggleItems).toHaveBeenCalledWith(["b"], false);
    await userEvent.click(screen.getByRole("checkbox", { name: "Milk 2 l" }));
    expect(mocks.state.toggleItems).toHaveBeenCalledWith(["m1"], true);
  });

  it("removes a recipe and offers to undo it", async () => {
    renderPage();
    await userEvent.click((await openGroup("Cake")).getByRole("option", { name: "Remove from list" }));
    expect(mocks.state.removeRecipe).toHaveBeenCalledWith("g1");
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Removed “Cake”", expect.anything()));
    const [, options] = mocks.toast.mock.calls[0] as unknown as [string, { actionProps: { onPress: () => void } }];
    options.actionProps.onPress();
    expect(mocks.state.restore).toHaveBeenCalledWith({ recipes: [group("g1", "Cake", [])], items: [] });
  });

  it("deletes a manual item with an undo", async () => {
    renderPage();
    await userEvent.click((await openItem("Milk")).getByRole("option", { name: "Remove from list" }));
    expect(mocks.state.removeItem).toHaveBeenCalledWith("m1");
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Removed “Milk”", expect.anything()));
  });

  it("clears the checked items with an undo", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Clear the cart" }));
    expect(mocks.state.clearChecked).toHaveBeenCalled();
    await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledWith("Cleared 1 checked item", expect.anything()));
  });

  it("keeps the cart folded away until it is opened", async () => {
    renderPage();
    expect(screen.queryByText("Sugar")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "In the cart" }));
    expect(screen.getByText("Sugar")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "In the cart" }));
    expect(screen.queryByText("Sugar")).toBeNull();
  });

  it("adds a typed item with its amount and unit", async () => {
    renderPage();
    fireEvent.change(screen.getByRole("textbox", { name: "Add an item" }), { target: { value: "2 l oat milk" } });
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect(mocks.state.addItem).toHaveBeenCalledWith({ name: "oat milk", amount: 2, unit: "l" });
    await vi.waitFor(() => expect((screen.getByRole("textbox", { name: "Add an item" }) as HTMLInputElement).value).toBe(""));
  });

  it("keeps the text when the item could not be saved", async () => {
    (mocks.state.addItem as ReturnType<typeof vi.fn>).mockResolvedValue(false);
    renderPage();
    fireEvent.change(screen.getByRole("textbox", { name: "Add an item" }), { target: { value: "Salt" } });
    await userEvent.click(screen.getByRole("button", { name: "Add item" }));
    expect((screen.getByRole("textbox", { name: "Add an item" }) as HTMLInputElement).value).toBe("Salt");
  });

  it("offers to try again when loading failed", () => {
    setState(null);
    mocks.state.isError = true;
    renderPage();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("shows amounts in the unit system of the account", () => {
    mocks.auth = { user: { id: "u1", units: "imperial" }, isLoading: false };
    setState(makeList({ recipes: [group("g1", "Cake", [item("a", "Flour", { amount: 454, unit: "g" })])], manual: [] }));
    renderPage();
    expect(screen.getByText(/lb|oz/)).toBeTruthy();
  });
});
