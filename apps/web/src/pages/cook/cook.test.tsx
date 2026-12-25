import type { PublicUser } from "@risu/shared/user";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeRecipe } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { Cook } from "./cook";

const mocks = vi.hoisted(() => ({
  user: null as Partial<PublicUser> | null,
  cookedNow: vi.fn(),
  isWakeLockSupported: true,
  events: [] as { id: string; cookedAt: string }[],
  toast: { success: vi.fn(), danger: vi.fn() },
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: mocks.user, userLoggedIn: mocks.user !== null }) }));
vi.mock("@/hooks/useRecipe", () => ({
  useRecipe: () => ({
    recipe: makeRecipe({
      id: "r1",
      title: "Curry",
      ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Flour", amount: 1, unit: "lb" }] }],
      stepCategories: [{
        name: "Curry",
        steps: [
          { id: "s1", text: "Fry the paste.", ingredientRefs: [] },
          { id: "s2", text: "Add the flour.", ingredientRefs: ["i1"] },
        ],
      }],
      stepPictureIds: ["s2"],
      imageVersion: 2,
    }),
    isLoading: false,
    error: null,
    retry: vi.fn(),
  }),
}));
vi.mock("@/hooks/useCooked", () => ({ useCooked: () => ({ events: mocks.events, cookedNow: mocks.cookedNow }) }));
vi.mock("./cookSession/useWakeLock", () => ({ useWakeLock: () => ({ isSupported: mocks.isWakeLockSupported, isActive: true }) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const renderCook = () => renderWithProviders(<Cook />, { route: "/recipe/r1/cook", path: "/recipe/:id/cook", otherRoutes: { "/recipe/:id": "Recipe page" } });

const next = () => userEvent.click(screen.getByRole("button", { name: /^(Next step|Finish)$/ }));

describe("cook mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.user = { id: "u1", units: "original" };
    mocks.events = [];
    mocks.isWakeLockSupported = true;
    mocks.cookedNow.mockResolvedValue(undefined);
  });

  it("shows the first step with where we are, and no way back", () => {
    renderCook();
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Fry the paste." })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous step" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("button", { name: "More" })).toBeTruthy();
    expect(screen.queryByTestId("page-footer")).toBeNull();
  });

  it("names the page after the recipe and tells a screen reader of each change of step", async () => {
    renderCook();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Curry");
    const said = () => screen.getAllByRole("status")[0].textContent;
    expect(said()).toBe("");
    await next();
    expect(said()).toMatch(/^Step 2 of 2: /);
    await next();
    expect(said()).toBe("Last step done");
    await userEvent.click(screen.getByRole("button", { name: "Previous step" }));
    await userEvent.click(screen.getByRole("button", { name: "Previous step" }));
    expect(said()).toBe("Step 1 of 2: Fry the paste.");
  });

  it("shows the step's picture and the ingredients it needs in the unit system of the account", async () => {
    mocks.user = { id: "u1", units: "metric" };
    renderCook();
    await next();
    expect(screen.getByText("Step 2 of 2")).toBeTruthy();
    expect(document.querySelector("img")?.getAttribute("src")).toContain("/steps/s2");
    expect(screen.getByText("Flour")).toBeTruthy();
    expect(screen.getByText("455 g")).toBeTruthy();
  });

  it("lists all ingredients at the chosen servings on a step that does not name them", async () => {
    renderCook();
    expect(screen.queryByText("Flour")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await userEvent.click(await screen.findByRole("option", { name: "Ingredients" }));
    const sheet = await screen.findByRole("dialog", { name: "Ingredients" });
    expect(within(sheet).getByText("Flour")).toBeTruthy();
    expect(within(sheet).getByText("1 lb")).toBeTruthy();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
  });

  it("goes back a step", async () => {
    renderCook();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Previous step" }));
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
  });

  it("ends with the done screen after the last step and logs it with Cooked it", async () => {
    mocks.events = [{ id: "e1", cookedAt: new Date(2025, 10, 24, 12).toISOString() }];
    renderCook();
    await next();
    await next();
    expect(screen.getByRole("heading", { name: "Last step done" })).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText("Add the flour.")).toHaveLength(1));
    expect(screen.getByText("You cooked this 1 time · last on 24 Nov 2025")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    expect(mocks.cookedNow).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Recipe page")).toBeTruthy();
  });

  it("goes back from the done screen to the last step", async () => {
    renderCook();
    await next();
    await next();
    await userEvent.keyboard("{ArrowLeft}");
    expect(screen.getByRole("heading", { name: "Add the flour." })).toBeTruthy();
    expect(screen.getByText("Step 2 of 2")).toBeTruthy();
  });

  it("goes back from the done screen with the Previous button, and forward again", async () => {
    renderCook();
    await next();
    await next();
    // The finished page is not a step: the progress bar keeps one segment per step
    expect(document.querySelectorAll("[aria-hidden='true'] > .h-1")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Previous step" }));
    expect(await screen.findByRole("heading", { name: "Add the flour." })).toBeTruthy();
    expect(screen.getByText("Step 2 of 2")).toBeTruthy();
    // The finished page stays in the DOM until its exit animation is over
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Last step done" })).toBeNull());
    await next();
    expect(await screen.findByRole("heading", { name: "Last step done" })).toBeTruthy();
  });

  it("offers Previous to a visitor on the done screen too", async () => {
    mocks.user = null;
    renderCook();
    await next();
    await next();
    expect(screen.getByRole("button", { name: "Previous step" })).toBeTruthy();
  });

  it("starts at the first step when opened again after finishing", async () => {
    const { unmount } = renderCook();
    await next();
    await next();
    expect(screen.getByRole("heading", { name: "Last step done" })).toBeTruthy();
    unmount();
    renderCook();
    expect(screen.getByText("Step 1 of 2")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Fry the paste." })).toBeTruthy();
  });

  it("keeps where it was when opened again before the last step", async () => {
    const { unmount } = renderCook();
    await next();
    unmount();
    renderCook();
    expect(screen.getByText("Step 2 of 2")).toBeTruthy();
  });

  it("closes without logging", async () => {
    renderCook();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(mocks.cookedNow).not.toHaveBeenCalled();
    expect(await screen.findByText("Recipe page")).toBeTruthy();
  });

  it("goes one step back when it was opened from the page of the recipe, so the recipe is in the history once", async () => {
    const { router } = renderWithProviders(<Cook />, { route: "/recipe/r1?tab=steps", path: "/recipe/:id/cook", otherRoutes: { "/recipe/:id": "Recipe page" } });
    await act(() => router.navigate("/recipe/r1/cook"));
    await userEvent.click(await screen.findByRole("button", { name: "Leave cooking mode" }));
    expect(await screen.findByText("Recipe page")).toBeTruthy();
    expect(router.state.historyAction).toBe("POP");
    expect(router.state.location.search).toBe("?tab=steps");
  });

  it("stays on the done screen when logging fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.cookedNow.mockRejectedValue(new Error("offline"));
    renderCook();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "Cooked it" }));
    expect(mocks.toast.danger).toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Last step done" })).toBeTruthy();
  });

  it("offers a visitor only to close", async () => {
    mocks.user = null;
    renderCook();
    await next();
    await next();
    expect(screen.queryByRole("button", { name: "Cooked it" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeTruthy();
  });

  it("keeps the screen on, with a switch in the menu", async () => {
    renderCook();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog");
    const toggle = within(sheet).getByRole("switch", { name: "Keep screen on" });
    expect((toggle as HTMLInputElement).checked).toBe(true);
    await userEvent.click(toggle);
    expect((toggle as HTMLInputElement).checked).toBe(false);
  });

  it("has no screen-on switch where the browser cannot keep the screen on", async () => {
    mocks.isWakeLockSupported = false;
    renderCook();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).queryByRole("switch")).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Start 5 min timer" })).toBeTruthy();
  });

  it("still lists the ingredients from the menu on the done screen", async () => {
    mocks.isWakeLockSupported = false;
    renderCook();
    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    const menu = within(await screen.findByRole("dialog"));
    expect(menu.getAllByRole("option").map((row) => row.textContent)).toEqual(["Ingredients"]);
    expect(menu.queryByRole("heading", { name: /Timer/ })).toBeNull();
  });
});
