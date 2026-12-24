import type { PublicUser } from "@risu/shared/user";
import type { RecipeOverview } from "@/models/recipe";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCategory, makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Home } from "./home";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  useLibrary: vi.fn(),
  drawn: vi.fn(),
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: mocks.useLibrary }));
vi.mock("@/hooks/useCategories", () => ({ useCategories: () => [makeCategory({ id: "c1", name: "Dinner" })] }));
const labels = vi.hoisted(() => []);
vi.mock("@/contexts/shoppingListContext", () => ({ useShoppingList: () => ({}) }));
vi.mock("@/hooks/useLabels", () => ({ useLabels: () => ({ labels, isLoading: false }) }));
// Counts how often a recipe is drawn: every row and card has one picture
vi.mock("@/components/recipe/recipePhoto/recipePhoto", () => ({ RecipePhoto: ({ recipe }: { recipe: { id: string } }) => mocks.drawn(recipe.id) }));

const recipe = (id: string, patch: Partial<RecipeOverview> = {}) => makeOverview({ id, title: id, ...patch });
const recipes = [recipe("Soup", { categoryIds: ["c1"] }), recipe("Stew"), recipe("Cake")];
const stubs = [{ id: "Salad", title: "Lentil salad", owner: { id: "u3", username: "anna", displayName: "Anna" }, available: false as const, savedAt: "2026-01-01T00:00:00Z", deletedAt: null }];

const library = (list = recipes) => ({ recipes: list, stubs, isLoading: false, isError: false, retry: vi.fn(), reload: vi.fn() });
function renderHome(list = recipes, route = "/") {
  mocks.useLibrary.mockReturnValue(library(list));
  return renderWithProviders(<Home />, { route });
}

const box = (name: string) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const checked = () => screen.getAllByRole<HTMLInputElement>("checkbox").filter((input) => input.checked).length;
const count = () => screen.getByText(/selected$/).textContent;
const startSelecting = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Select recipes" }));
  await screen.findByRole("button", { name: "Stop selecting" });
};

describe("selecting recipes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.user = { id: "u1" };
  });
  afterEach(() => vi.useRealTimers());

  it("is not offered to a visitor, nor a long press", async () => {
    mocks.user = null;
    renderHome();
    expect(screen.queryByRole("button", { name: "Select recipes" })).toBeNull();
    expect(fireEvent.contextMenu(screen.getByRole("link", { name: /Soup/ }))).toBe(true);
  });

  it("turns the recipes into checkboxes and the search into the count, with nothing selected", async () => {
    renderHome();
    await startSelecting();
    expect(count()).toBe("0 selected");
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("link", { name: /Soup|Lentil salad/ })).toBeNull();
    expect(screen.queryByRole("link", { name: "What can I cook?" })).toBeNull();
    expect(screen.getByRole("group", { name: "For the selected recipes" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Dinner" })).toBeTruthy();
    await userEvent.click(box("Soup"));
    await userEvent.click(screen.getByText("Stew"));
    expect(count()).toBe("2 selected");
    await userEvent.click(box("Soup"));
    expect([box("Soup").checked, box("Stew").checked, count()]).toEqual([false, true, "1 selected"]);
  });

  it("selects the recipe that is held, in the list and among the cards", async () => {
    renderHome();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fireEvent.pointerDown(screen.getByRole("link", { name: /Stew/ }), { pointerType: "touch", isPrimary: true });
    act(() => void vi.advanceTimersByTime(500));
    await waitFor(() => expect(box("Stew").checked).toBe(true));
    // The finger is lifted over what is a checkbox by now
    fireEvent.click(box("Stew"), { detail: 1 });
    expect(count()).toBe("1 selected");
    vi.useRealTimers();
    await userEvent.click(screen.getByRole("button", { name: "Show as cards" }));
    expect(box("Stew").checked).toBe(true);
  });

  it("selects all the filter shows, keeps what it hides, and then none", async () => {
    renderHome();
    await startSelecting();
    await userEvent.click(box("Cake"));
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    await userEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(count()).toBe("2 selected");
    await userEvent.click(screen.getByRole("button", { name: "Select none" }));
    expect(count()).toBe("0 selected");
  });

  it("selects recipes that are not drawn yet as well", async () => {
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    renderHome(Array.from({ length: 100 }, (_, index) => recipe(`r${index}`)));
    await startSelecting();
    await userEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect([count(), checked()]).toEqual(["100 selected", 30]);
    vi.unstubAllGlobals();
  });

  it("draws only the row that is tapped", async () => {
    renderHome(Array.from({ length: 300 }, (_, index) => recipe(`r${index}`)));
    await startSelecting();
    mocks.drawn.mockClear();
    await userEvent.click(box("r7"));
    expect(checked()).toBe(1);
    expect(new Set(mocks.drawn.mock.calls.flat())).toEqual(new Set(["r7"]));
  });

  it("ends with the button, Escape and the back button, each time on the entry it started from", async () => {
    const { router } = renderHome();
    const { key } = router.state.location;
    for (const end of [
      () => userEvent.click(screen.getByRole("button", { name: "Stop selecting" })),
      () => userEvent.keyboard("{Escape}"),
      () => act(() => router.navigate(-1)),
    ]) {
      await startSelecting();
      await userEvent.click(box("Soup"));
      await end();
      await waitFor(() => expect(screen.getByRole("searchbox")).toBeTruthy());
      expect(router.state.location.key).toBe(key);
      expect(screen.queryByRole("checkbox")).toBeNull();
    }
    await startSelecting();
    expect(count()).toBe("0 selected");
  });

  it("leaves the page only once however often it is ended", async () => {
    const { router } = renderHome();
    const { key } = router.state.location;
    await startSelecting();
    const stop = screen.getByRole("button", { name: "Stop selecting" });
    act(() => {
      stop.click();
      stop.click();
    });
    await waitFor(() => expect(router.state.location.key).toBe(key));
  });

  it("keeps a filter that was changed meanwhile", async () => {
    const { router } = renderHome();
    await startSelecting();
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    await userEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
    await waitFor(() => expect(router.state.location.search).toContain("c1"));
    expect(router.state.location.state).toBeNull();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.getByRole("searchbox")).toBeTruthy();
  });

  it("does not bring the filter along when a link leaves the selection", async () => {
    const { router } = renderHome();
    await startSelecting();
    await userEvent.click(screen.getByRole("radio", { name: "Dinner" }));
    await waitFor(() => expect(router.state.location.search).toContain("c1"));
    await act(() => router.navigate("/"));
    expect(router.state.location.search).toBe("");
    expect(screen.getByRole("link", { name: /Stew/ })).toBeTruthy();
  });

  it("ends when the recipes cannot be loaded any more, as that page has no bar to leave it with", async () => {
    const { router } = renderHome();
    const { key } = router.state.location;
    await startSelecting();
    mocks.useLibrary.mockReturnValue({ ...library(), isError: true });
    await userEvent.click(box("Soup"));
    await waitFor(() => expect(router.state.location.key).toBe(key));
  });

  it("hands the focus from one button to the other", async () => {
    renderHome();
    await startSelecting();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Stop selecting" })));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Select recipes" })));
  });
});
