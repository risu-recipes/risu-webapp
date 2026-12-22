import type { FoodNameEntry, FoodNamesList } from "@risu/shared/foods/foodApi";
import type { Ingredient } from "../../../../models/recipe";
import { testAmbiguous, testFoods, testHints } from "@risu/shared/foods/testFoods";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetFoodIndexCache } from "../../../../hooks/useFoodIndex";
import { IngredientRow } from "../ingredientRow";
import { sheetOptionsFor } from "./editorFoods";
import { FoodsProvider } from "./foodsContext";
import { liveMatchDelayMs } from "./useFoodLink";

const mocks = vi.hoisted(() => ({ isAdmin: false, open: vi.fn(), getFoodNames: vi.fn() }));

const parents: Record<string, string> = { "red-onion": "onion", "spring-onion": "onion" };
const foods: FoodNameEntry[] = [
  ...testFoods.map((food) => ({ ...food, parent: parents[food.id] ?? null, image: null, aisle: food.id.endsWith("onion") ? "produce" as const : "other" as const, uses: 0 })),
  {
    id: "shallot",
    names: { en: { name: "Shallot", plural: "Shallots", spellings: [] }, de: { name: "Schalotte", plural: "Schalotten", spellings: [] } },
    parent: "onion",
    image: null,
    aisle: "produce",
    uses: 0,
  },
];
const list: FoodNamesList = { foods, ambiguous: testAmbiguous, hints: testHints };

vi.mock("../../../../api/foods", () => ({ getFoodNames: mocks.getFoodNames }));
// Called through, so the tests can tell whether a closed sheet worked out its options
vi.mock("./editorFoods", async (importOriginal) => {
  const original = await importOriginal<typeof import("./editorFoods")>();
  return { ...original, sheetOptionsFor: vi.fn(original.sheetOptionsFor) };
});
vi.mock("../../../../contexts/authContext", () => ({ useAuth: () => ({ isAdmin: mocks.isAdmin }) }));

const Harness = ({ initial = {}, onEnter = vi.fn() }: { initial?: Partial<Ingredient>; onEnter?: () => void }) => {
  const [ingredient, setIngredient] = useState<Ingredient>({ id: "i1", name: "", amount: 2, unit: "", ...initial });
  return (
    <FoodsProvider language="en">
      <IngredientRow
        ingredient={ingredient}
        handle={null}
        index={0}
        count={1}
        handlers={{ change: (_index, next) => setIngredient(next), move: vi.fn(), remove: vi.fn(), enter: (_index, e) => e.key === "Enter" && onEnter() }}
      />
      <output data-testid="ingredient">{JSON.stringify({ name: ingredient.name, food: ingredient.food ?? "auto" })}</output>
    </FoodsProvider>
  );
};

const field = () => screen.getByRole("combobox", { name: "Ingredient" }) as HTMLInputElement;
const stored = () => JSON.parse(screen.getByTestId("ingredient").textContent ?? "{}") as { name: string; food: string };
const picture = () => document.querySelector<HTMLElement>(".food-picture")!;
/** Waits until the food list has loaded (the picture of a linked name shows then) */
const loaded = () => new Promise((resolve) => setTimeout(resolve, 0));

async function openSheet() {
  await userEvent.click(picture());
  return screen.findByRole("dialog");
}

describe("food linking in the ingredient row", () => {
  beforeEach(() => {
    resetFoodIndexCache();
    mocks.isAdmin = false;
    mocks.getFoodNames.mockReset();
    mocks.getFoodNames.mockResolvedValue(list);
    vi.spyOn(window, "open").mockImplementation(mocks.open);
    mocks.open.mockReset();
  });

  it("suggests nothing on focus, then at most six foods after typing, none highlighted", async () => {
    render(<Harness />);
    await act(loaded);
    await userEvent.click(field());
    expect(screen.queryByRole("listbox")).toBeNull();
    await userEvent.keyboard("oni");
    const options = await screen.findAllByRole("option");
    expect(options.length).toBeGreaterThan(1);
    expect(options.length).toBeLessThanOrEqual(6);
    expect(options[0].textContent).toContain("Onion");
    for (const option of options) {
      expect(option.hasAttribute("data-focused")).toBe(false);
      expect(option.getAttribute("aria-selected")).not.toBe("true");
    }
  });

  it("moves on with Enter and keeps the typed text when no option was reached with the arrows", async () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    await act(loaded);
    await userEvent.type(field(), "oni");
    await screen.findAllByRole("option");
    await userEvent.keyboard("{Enter}");
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(stored()).toEqual({ name: "oni", food: "auto" });
  });

  it("picks with the arrow keys and Enter, completes the word and does not move on", async () => {
    const onEnter = vi.fn();
    render(<Harness onEnter={onEnter} />);
    await act(loaded);
    await userEvent.type(field(), "oni");
    await screen.findAllByRole("option");
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onEnter).not.toHaveBeenCalled();
    // Onion is what the name matches anyway, so nothing is stored: the recipe follows changes to the food list
    expect(stored()).toEqual({ name: "Onion", food: "auto" });
    await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
    expect(picture().getAttribute("data-link")).toBe("matched");
  });

  it("completes the words typed when a suggestion is tapped", async () => {
    render(<Harness />);
    await act(loaded);
    await userEvent.type(field(), "red oni");
    await userEvent.click(await screen.findByRole("option", { name: /Red onion/ }));
    expect(stored()).toEqual({ name: "Red onion", food: "auto" });
  });

  it("keeps text that is not the start of the food's name and only links it", async () => {
    render(<Harness />);
    await act(loaded);
    await userEvent.type(field(), "Schalotte");
    const option = await screen.findByRole("option", { name: /Shallot/ });
    expect(option.textContent).toContain("also Schalotte");
    await userEvent.click(option);
    // The name matches the food by its German name, so the link is automatic
    expect(stored()).toEqual({ name: "Schalotte", food: "auto" });
  });

  it("stores a picked food the name does not match on its own", async () => {
    render(<Harness />);
    await act(loaded);
    await userEvent.type(field(), "onion p");
    await userEvent.click(await screen.findByRole("option", { name: /Onion powder/ }));
    expect(stored()).toEqual({ name: "Onion powder", food: "auto" });
    await userEvent.clear(field());
    await userEvent.type(field(), "black oni");
    await userEvent.click(await screen.findByRole("option", { name: /Nigella seeds/ }));
    expect(stored()).toEqual({ name: "black oni", food: "nigella-seeds" });
    expect(picture().getAttribute("data-link")).toBe("chosen");
    expect(picture().getAttribute("aria-label")).toBe("Food: Nigella seeds");
  });

  it("shows a faint icon for an unlinked name and the food's picture once the name matches after a pause", async () => {
    render(<Harness />);
    await act(loaded);
    expect(picture().getAttribute("data-link")).toBe("unlinked");
    expect(picture().getAttribute("aria-label")).toBe("Choose food");
    expect(picture().getAttribute("tabindex")).not.toBe("0");
    await userEvent.type(field(), "2 red onions");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(picture().getAttribute("data-link")).toBe("matched"), { timeout: liveMatchDelayMs * 5 });
    expect(picture().getAttribute("aria-label")).toBe("Food: Red onion");
  });

  it("marks the field as linked only while the name has a food, so an unlinked name shows in grey", async () => {
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    const wrapper = () => field().closest(".food-name-field")!;
    expect(wrapper().hasAttribute("data-linked")).toBe(true);
    await userEvent.clear(field());
    await userEvent.type(field(), "A splash of love");
    await waitFor(() => expect(wrapper().hasAttribute("data-linked")).toBe(false), { timeout: liveMatchDelayMs * 5 });
  });

  it("shows a linked food's aisle icon on a tile while its picture is missing, and the faint Shapes icon only when unlinked", async () => {
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    // Pictures never load in the test DOM, so the stand-in shows
    expect(picture().querySelector(".food-avatar")?.getAttribute("data-aisle")).toBe("produce");
    expect(picture().querySelector(".lucide-carrot")).not.toBeNull();
    expect(picture().querySelector(".food-picture__none")).toBeNull();
    await userEvent.clear(field());
    await userEvent.type(field(), "A splash of love");
    await waitFor(() => expect(picture().getAttribute("data-link")).toBe("unlinked"), { timeout: liveMatchDelayMs * 5 });
    expect(picture().querySelector(".food-avatar")).toBeNull();
    expect(picture().querySelector(".food-picture__none")).not.toBeNull();
  });

  it("mounts the sheet only while it is open, and works out its options once while open", async () => {
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    vi.mocked(sheetOptionsFor).mockClear();
    await userEvent.type(field(), "s");
    expect(sheetOptionsFor).not.toHaveBeenCalled();
    const sheet = await openSheet();
    expect(sheetOptionsFor).toHaveBeenCalledTimes(1);
    // Searching in the sheet leaves the options without a search alone
    await userEvent.type(within(sheet).getByRole("searchbox", { name: "Search foods" }), "gar");
    expect(sheetOptionsFor).toHaveBeenCalledTimes(1);
    // The first Escape clears the search, the second closes the sheet
    await userEvent.keyboard("{Escape}{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // A sheet opened again starts without the search
    expect(within(await openSheet()).getByRole<HTMLInputElement>("searchbox", { name: "Search foods" }).value).toBe("");
  });

  it("names the unit of the line in the sheet in the app language", async () => {
    render(<Harness initial={{ name: "Olive oil", unit: "tbsp", info: "cold pressed" }} />);
    await act(loaded);
    expect(within(await openSheet()).getByText("2 tbsp Olive oil · cold pressed")).toBeTruthy();
  });

  it("does not move the caret or take focus when the picture is tapped", async () => {
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    await userEvent.click(field());
    field().setSelectionRange(3, 3);
    await userEvent.pointer({ keys: "[MouseLeft>]", target: picture() });
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(3);
  });

  it("chooses a food in the sheet, marks it and closes", async () => {
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    let sheet = await openSheet();
    expect(within(sheet).getByText("Food for this ingredient")).toBeTruthy();
    expect(within(sheet).getByText("2 Red onion")).toBeTruthy();
    const current = within(sheet).getByRole("option", { name: /^Red onion/ });
    expect(current.textContent).toContain("Matched automatically");
    // The family of the current food comes next
    expect(within(sheet).getByRole("option", { name: /^Onion$/ })).toBeTruthy();
    // Already automatic, so there is nothing to go back to
    expect(within(sheet).queryByRole("option", { name: /Match automatically/ })).toBeNull();
    await userEvent.click(within(sheet).getByRole("option", { name: /Shallot/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored()).toEqual({ name: "Red onion", food: "shallot" });

    sheet = await openSheet();
    expect(within(sheet).getByRole("option", { name: /Shallot/ }).textContent).toContain("Chosen by you");
    expect(within(sheet).getByRole("option", { name: /Match automatically/ }).textContent).toContain("Would link: Red onion");
    await userEvent.click(within(sheet).getByRole("option", { name: /No food/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored()).toEqual({ name: "Red onion", food: "none" });
    expect(picture().getAttribute("data-link")).toBe("none");

    sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("option", { name: /Match automatically/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(stored()).toEqual({ name: "Red onion", food: "auto" });
  });

  it("searches in the sheet and offers admins to add a missing food", async () => {
    render(<Harness initial={{ name: "Gochujang" }} />);
    await act(loaded);
    let sheet = await openSheet();
    expect(within(sheet).getByText("No food found")).toBeTruthy();
    expect(within(sheet).queryByRole("button", { name: "Add as new food" })).toBeNull();
    expect(within(sheet).queryByRole("option", { name: /Match automatically/ })).toBeNull();
    await userEvent.type(within(sheet).getByRole("searchbox", { name: "Search foods" }), "garl");
    await userEvent.click(within(sheet).getByRole("option", { name: /Garlic/ }));
    expect(stored()).toEqual({ name: "Gochujang", food: "garlic" });
    sheet = await openSheet();
    expect(within(sheet).getByRole("option", { name: /Match automatically/ }).textContent).toContain("Finds no food for this name yet");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    mocks.isAdmin = true;
    await userEvent.click(field());
    await userEvent.clear(field());
    await userEvent.type(field(), "Gochujang");
    sheet = await openSheet();
    await userEvent.click(within(sheet).getByRole("button", { name: "Add as new food" }));
    expect(mocks.open).toHaveBeenCalledWith("/admin/foods/new?name=Gochujang", "_blank", "noopener");
  });

  it("goes back to automatic matching once the name drops the chosen food, and keeps it while the name grows", async () => {
    render(<Harness initial={{ name: "Red onion", food: "red-onion" }} />);
    await act(loaded);
    await userEvent.type(field(), ", chopped");
    expect(stored()).toEqual({ name: "Red onion, chopped", food: "red-onion" });
    await userEvent.clear(field());
    expect(stored().food).toBe("auto");
    // Suggestions show again
    await userEvent.type(field(), "oni");
    expect((await screen.findAllByRole("option")).length).toBeGreaterThan(0);
  });

  it("says in the sheet when the foods could not be loaded, and tries again", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getFoodNames.mockRejectedValueOnce(new Error("offline"));
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    const sheet = await openSheet();
    expect(within(sheet).getByText("Could not load the foods")).toBeTruthy();
    expect(within(sheet).queryByRole("status", { name: "Loading" })).toBeNull();
    await userEvent.click(within(sheet).getByRole("button", { name: "Try again" }));
    expect(await within(sheet).findByRole("option", { name: /^Red onion/ })).toBeTruthy();
    expect(within(sheet).queryByText("Could not load the foods")).toBeNull();
    expect(mocks.getFoodNames).toHaveBeenCalledTimes(2);
  });

  it("shows that the foods are loading in the sheet", async () => {
    mocks.getFoodNames.mockReturnValue(new Promise(() => {}));
    render(<Harness initial={{ name: "Red onion" }} />);
    const sheet = await openSheet();
    expect(within(sheet).getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("opens the sheet from the row menu", async () => {
    render(<Harness initial={{ name: "Red onion" }} />);
    await act(loaded);
    await userEvent.click(screen.getByRole("button", { name: "Row options" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Food: Red onion…" }));
    expect((await screen.findByRole("dialog")).textContent).toContain("Food for this ingredient");
  });

  it("names the row menu entry for an unlinked name", async () => {
    render(<Harness initial={{ name: "A splash of love" }} />);
    await act(loaded);
    await userEvent.click(screen.getByRole("button", { name: "Row options" }));
    expect(await screen.findByRole("menuitem", { name: "Choose food…" })).toBeTruthy();
  });
});
