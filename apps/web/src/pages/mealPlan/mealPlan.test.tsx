import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { PublicUser } from "@risu/shared/user";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan, makeView, planHousehold } from "@/test/mealPlanFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { MealPlan } from "./mealPlan";

const mocks = vi.hoisted(() => ({
  plan: { view: undefined as unknown, isLoading: false, error: undefined as unknown, retry: vi.fn(), reload: vi.fn() },
  actions: { isPending: false, place: vi.fn(), move: vi.fn(), clear: vi.fn(), reroll: vi.fn(), fill: vi.fn() },
  range: [] as unknown[],
  library: { recipes: [] as unknown[], isLoading: false },
  getMealPlan: vi.fn(),
  user: { id: "u1", planView: "week" } as Pick<PublicUser, "id" | "planView">,
  savePreference: vi.fn(),
}));

vi.mock("./useMealPlan", () => ({
  useMealPlan: (range: unknown) => {
    mocks.range.push(range);
    return mocks.plan;
  },
}));
vi.mock("./useEntryActions", () => ({ useEntryActions: () => mocks.actions }));
vi.mock("@/utils/dates/localDay", () => ({ localDay: () => "2026-12-16" }));
vi.mock("@/hooks/usePreferences", () => ({ usePreferences: () => ({ user: mocks.user, save: mocks.savePreference }) }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: () => mocks.library }));
vi.mock("@/api/mealPlan", () => ({ getMealPlan: mocks.getMealPlan, addRangeToList: vi.fn(), listRules: vi.fn().mockResolvedValue([{ id: "x" }]), getMatches: vi.fn().mockResolvedValue({ matches: [], total: 0 }), getSuggestions: vi.fn().mockResolvedValue({ suggestions: [] }) }));

const rule = makeEntry({ id: "e2", slotId: "lunch", title: "Lentil salad", source: { type: "rule", ruleId: "x", ruleName: "Light lunch" }, addedBy: null });
const entries: MealPlanEntry[] = [makeEntry(), rule, makeEntry({ id: "e3", date: "2026-12-17", slotId: "dinner", title: "Leftovers", recipeId: null, recipe: null, note: "From Sunday" })];

const renderPage = () =>
  render(
    <MemoryRouter>
      <MealPlan />
    </MemoryRouter>
  );

describe("meal plan page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.range = [];
    mocks.user = { id: "u1", planView: "week" };
    mocks.library = { recipes: [], isLoading: false };
    mocks.plan = { view: makeView(entries, makePlan({ showPastDays: true })), isLoading: false, error: undefined, retry: vi.fn(), reload: vi.fn() };
    for (const action of Object.values(mocks.actions)) {
      if (typeof action === "function") (action as ReturnType<typeof vi.fn>).mockResolvedValue(true);
    }
  });

  it("shows placeholder days while the plan loads", () => {
    mocks.plan = { ...mocks.plan, view: undefined, isLoading: true };
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("shows the week with a card per day, marks today and shows each meal without who planned it", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Meal plan" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /14\s–\s20 Dec/ })).toBeTruthy();
    const today = screen.getByRole("group", { name: "Wed 16, today" });
    expect(today.getAttribute("data-today")).toBe("true");
    expect(within(today).getByRole("button", { name: "Lentil salad" })).toBeTruthy();
    expect(within(today).getByText("Add")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Thu 17" })).getByText("From Sunday")).toBeTruthy();
    expect(within(today).getByRole("link", { name: "Open Shakshuka" }).getAttribute("href")).toBe("/recipe/r1");
    expect(screen.getByRole("group", { name: "Mon 14" }).getAttribute("data-today")).toBe("false");
  });

  it("opens the week with today's card in view", () => {
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    renderPage();
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(scroll.mock.contexts[0]).toBe(screen.getByRole("group", { name: "Wed 16, today" }));
    scroll.mockRestore();
  });

  it("asks the plan for the week around today", () => {
    renderPage();
    expect(mocks.range[0]).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("opens the week of the plan's today when the device's date is in another week", () => {
    // Wednesday 16 on the device, already Monday 21 in the household's zone
    mocks.plan = { ...mocks.plan, view: makeView([], makePlan({ showPastDays: true, today: "2026-12-21" })) };
    renderPage();
    expect(mocks.range.at(-1)).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(screen.getByRole("group", { name: "Mon 21, today" }).getAttribute("data-today")).toBe("true");
  });

  it("names a shared plan after the household and says in the sheet of a meal who added it", async () => {
    mocks.plan.view = makeView(entries, makePlan({ showPastDays: true, household: planHousehold }));
    renderPage();
    expect(screen.getByRole("heading", { name: "Home plan" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Shakshuka" }));
    expect((await screen.findByRole("dialog")).textContent).toContain("added by Jan");
  });

  it("steps to the next week and back to today", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Next week" }));
    expect(mocks.range.at(-1)).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    await userEvent.click(screen.getByRole("button", { name: /21\s–\s27 Dec, go to today/ }));
    expect(mocks.range.at(-1)).toEqual({ from: "2026-12-14", to: "2026-12-20" });
  });

  it("switches between week and month with one button, and saves the choice with the account", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Show month" }));
    expect(screen.getByRole("button", { name: "Next month" })).toBeTruthy();
    expect(mocks.savePreference).toHaveBeenLastCalledWith({ planView: "month" });
    await userEvent.click(screen.getByRole("button", { name: "Show week" }));
    expect(screen.getByRole("button", { name: "Next week" })).toBeTruthy();
    expect(mocks.savePreference).toHaveBeenLastCalledWith({ planView: "week" });
  });

  it("opens with the month when the account had it last", () => {
    mocks.user = { id: "u1", planView: "month" };
    renderPage();
    expect(mocks.range[0]).toEqual({ from: "2026-11-30", to: "2027-01-03" });
    expect(screen.getByRole("button", { name: "Show week" })).toBeTruthy();
    expect(mocks.savePreference).not.toHaveBeenCalled();
  });

  it("shows the month with dots for planned meals and lists the picked day", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Show month" }));
    expect(mocks.range.at(-1)).toEqual({ from: "2026-11-30", to: "2027-01-03" });
    expect(screen.getByRole("button", { name: "Wed 16 Dec, 2 meals planned" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thu 17 Dec, 1 meal planned" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Thu 17 Dec, 1 meal planned" }));
    expect(within(screen.getByRole("group", { name: "Thu 17 Dec" })).getByText("Leftovers")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Thu 17 Dec" })).getByText("From Sunday")).toBeTruthy();
  });

  it("starts the shopping list with the shown week from today on", async () => {
    mocks.getMealPlan.mockResolvedValue(makeView(entries));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Add to shopping list" }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByLabelText("From") as HTMLInputElement).value).toBe("2026-12-16");
    expect((within(dialog).getByLabelText("To") as HTMLInputElement).value).toBe("2026-12-20");
  });

  it("starts the shopping list with only the selected day in the month view", async () => {
    mocks.getMealPlan.mockResolvedValue(makeView(entries));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Show month" }));
    await userEvent.click(screen.getByRole("button", { name: "Thu 17 Dec, 1 meal planned" }));
    await userEvent.click(screen.getByRole("button", { name: "Add to shopping list" }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByLabelText("From") as HTMLInputElement).value).toBe("2026-12-17");
    expect((within(dialog).getByLabelText("To") as HTMLInputElement).value).toBe("2026-12-17");
  });

  it("adds a recipe to an empty slot through the sheet", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Add recipe for Breakfast on Mon 14 Dec" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Breakfast, Mon 14 Dec")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("radio", { name: "Own text" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Meal/ }), "Pancakes");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(mocks.actions.place).toHaveBeenCalledWith({ date: "2026-12-14", slotId: "breakfast" }, { title: "Pancakes" });
  });

  it("picks from the library, and in a household plan shows private recipes last and disabled with a hint", async () => {
    mocks.plan.view = makeView(entries, makePlan({ showPastDays: true, household: planHousehold }));
    mocks.library = { recipes: [makeOverview({ id: "p", title: "Apple pie", visibility: "private" }), makeOverview({ id: "s", title: "Stew", visibility: "household" })], isLoading: false };
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Add recipe for Breakfast on Mon 14 Dec" }));
    const results = within(await screen.findByRole("list", { name: "Recipes" }));
    const buttons = results.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([expect.stringContaining("Stew"), expect.stringContaining("Apple pie")]);
    expect(buttons[1].hasAttribute("disabled") || buttons[1].getAttribute("aria-disabled") === "true").toBe(true);
    expect(results.getByText("Private: only you can see it. Set it to Household to plan it here.")).toBeTruthy();
    await userEvent.click(buttons[0]);
    expect(mocks.actions.place).toHaveBeenCalledWith({ date: "2026-12-14", slotId: "breakfast" }, { recipeId: "s" });
  });

  it("opens the menu of an entry, which re-rolls a rule's meal", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: /Lentil salad/ }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("option", { name: /Re-roll/ }));
    expect(mocks.actions.reroll).toHaveBeenCalledWith(expect.objectContaining({ id: "e2" }));
  });

  it("shows an error state with a retry when the plan cannot be loaded", async () => {
    mocks.plan = { view: undefined, isLoading: false, error: new Error("down"), retry: vi.fn(), reload: vi.fn() };
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mocks.plan.retry).toHaveBeenCalled();
  });

  it("always offers to fill the shown days, with the rules beside it", async () => {
    renderPage();
    const group = screen.getByRole("group", { name: "Fill the plan" });
    expect(within(group).getByRole("link", { name: "Rules" }).getAttribute("href")).toBe("/meal-plan/rules");
    await userEvent.click(within(group).getByRole("button", { name: "Fill" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Fill empty slots" }));
    expect(mocks.actions.fill).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-20" }, false);
  });

  it("opens the plan's settings with the gear", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Meal plan settings" }).getAttribute("href")).toBe("/meal-plan/settings");
  });

  it("regenerates the shown days", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Fill" }));
    await userEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    expect(mocks.actions.fill).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-20" }, true);
  });

  describe("with past days hidden (the default)", () => {
    beforeEach(() => {
      mocks.plan.view = makeView(entries, makePlan({ showPastDays: false }));
    });

    it("starts the week at today and stops the arrow back at the current week", async () => {
      renderPage();
      expect(screen.queryByRole("group", { name: "Mon 14" })).toBeNull();
      expect(screen.queryByRole("group", { name: "Tue 15" })).toBeNull();
      expect(screen.getByRole("group", { name: "Wed 16, today" })).toBeTruthy();
      expect(screen.getByRole("group", { name: "Sun 20" })).toBeTruthy();
      expect((screen.getByRole("button", { name: "Previous week" }) as HTMLButtonElement).disabled).toBe(true);
      await userEvent.click(screen.getByRole("button", { name: "Next week" }));
      expect(screen.getByRole("group", { name: "Mon 21" })).toBeTruthy();
      expect((screen.getByRole("button", { name: "Previous week" }) as HTMLButtonElement).disabled).toBe(false);
      await userEvent.click(screen.getByRole("button", { name: "Previous week" }));
      expect(screen.getByRole("group", { name: "Wed 16, today" })).toBeTruthy();
    });

    it("greys out past days in the month view, keeps today picked and stops at the current month", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Show month" }));
      const past = screen.getByRole("button", { name: /^Mon 14 Dec, / }) as HTMLButtonElement;
      expect(past.disabled).toBe(true);
      expect((screen.getByRole("button", { name: /^Wed 16 Dec, / }) as HTMLButtonElement).disabled).toBe(false);
      expect(screen.getByRole("button", { name: /^Wed 16 Dec, / }).getAttribute("aria-pressed")).toBe("true");
      expect((screen.getByRole("button", { name: "Previous month" }) as HTMLButtonElement).disabled).toBe(true);
      await userEvent.click(screen.getByRole("button", { name: "Next month" }));
      expect((screen.getByRole("button", { name: "Previous month" }) as HTMLButtonElement).disabled).toBe(false);
    });
  });

  it("goes back to earlier weeks when past days are shown", async () => {
    renderPage();
    expect((screen.getByRole("button", { name: "Previous week" }) as HTMLButtonElement).disabled).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Previous week" }));
    expect(screen.getByRole("group", { name: "Mon 7" })).toBeTruthy();
  });
});
