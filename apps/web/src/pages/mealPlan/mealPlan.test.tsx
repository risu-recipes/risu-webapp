import type { MealPlanEntry } from "@risu/shared/mealPlan";
import type { PublicUser } from "@risu/shared/user";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeEntry, makePlan, makeView, planHousehold } from "@/test/mealPlanFixtures";
import { makeOverview } from "@/test/recipeFixtures";
import { MealPlan } from "./mealPlan";

const mocks = vi.hoisted(() => ({
  plan: { view: undefined as object | undefined, isLoading: false, error: undefined as unknown, retry: vi.fn(), reload: vi.fn() },
  actions: { isPending: false, place: vi.fn(), move: vi.fn(), clear: vi.fn(), reroll: vi.fn(), fill: vi.fn() },
  range: [] as unknown[],
  /** The last day that is loaded; undefined: all that are asked for */
  loadedTo: undefined as string | undefined,
  library: { recipes: [] as unknown[], isLoading: false },
  getMealPlan: vi.fn(),
  user: { id: "u1", planView: "week" } as Pick<PublicUser, "id" | "planView">,
  savePreference: vi.fn(),
}));

vi.mock("./useMealPlan", () => ({
  useMealPlan: ({ from, to }: { from: string; to: string }) => {
    mocks.range.push({ from, to });
    return { ...mocks.plan, view: mocks.plan.view && { ...mocks.plan.view, from, to: mocks.loadedTo ?? to } };
  },
}));
vi.mock("./useEntryActions", () => ({ useEntryActions: () => mocks.actions }));
vi.mock("@/utils/dates/localDay", () => ({ localDay: () => "2026-12-16" }));
vi.mock("@/hooks/usePreferences", () => ({ usePreferences: () => ({ user: mocks.user, save: mocks.savePreference }) }));
vi.mock("@/hooks/useLibrary", () => ({ useLibrary: () => mocks.library }));
vi.mock("@/api/mealPlan", () => ({ getMealPlan: mocks.getMealPlan, addRangeToList: vi.fn(), listRules: vi.fn().mockResolvedValue([{ id: "x" }]), getMatches: vi.fn().mockResolvedValue({ matches: [], total: 0 }), getSuggestions: vi.fn().mockResolvedValue({ suggestions: [] }) }));

const rule = makeEntry({ id: "e2", slotId: "lunch", title: "Lentil salad", source: { type: "rule", ruleId: "x", ruleName: "Light lunch" }, addedBy: null });
const entries: MealPlanEntry[] = [makeEntry(), rule, makeEntry({ id: "e3", date: "2026-12-17", slotId: "dinner", title: "Leftovers", recipeId: null, recipe: null, note: "From Sunday" })];

/** What is watched for coming on or leaving the screen */
let watched: { callback: (entries: { isIntersecting: boolean }[]) => void; element?: Element }[] = [];

class FakeObserver {
  entry: (typeof watched)[number];
  constructor(callback: (typeof watched)[number]["callback"]) {
    this.entry = { callback };
    watched.push(this.entry);
  }

  observe(element: Element) {
    this.entry.element = element;
  }

  disconnect() {
    watched = watched.filter((entry) => entry !== this.entry);
  }
}

const isTodayCard = (element?: Element) => element?.getAttribute("data-today") === "true";
const showToday = (isIntersecting: boolean) => act(() => watched.filter(({ element }) => isTodayCard(element)).forEach(({ callback }) => callback([{ isIntersecting }])));
const reachEnd = () => act(() => watched.filter(({ element }) => !isTodayCard(element)).forEach(({ callback }) => callback([{ isIntersecting: true }])));

const calendarDay = (name: RegExp) => screen.getByRole("button", { name });

const renderPage = () =>
  render(
    <MemoryRouter>
      <MealPlan />
    </MemoryRouter>
  );

describe("meal plan page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    // The calendar marks today by the clock, in the plan's time zone
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-16T11:00:00Z") });
    vi.stubGlobal("IntersectionObserver", FakeObserver);
    sessionStorage.clear();
    watched = [];
    mocks.range = [];
    mocks.loadedTo = undefined;
    mocks.user = { id: "u1", planView: "week" };
    mocks.library = { recipes: [], isLoading: false };
    mocks.plan = { view: makeView(entries, makePlan()), isLoading: false, error: undefined, retry: vi.fn(), reload: vi.fn() };
    for (const action of Object.values(mocks.actions)) {
      if (typeof action === "function") (action as ReturnType<typeof vi.fn>).mockResolvedValue(true);
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows placeholder days while the plan loads", () => {
    mocks.plan = { ...mocks.plan, view: undefined, isLoading: true };
    renderPage();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
  });

  it("lists the days from today on, marks today and shows each meal without who planned it", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Meal plan" })).toBeTruthy();
    const today = screen.getByRole("group", { name: "Wed 16, today" });
    expect(today.getAttribute("data-today")).toBe("true");
    expect(within(today).getByRole("button", { name: "Lentil salad" })).toBeTruthy();
    expect(within(today).getByText("Add")).toBeTruthy();
    expect(within(screen.getByRole("group", { name: "Thu 17" })).getByText("From Sunday")).toBeTruthy();
    expect(within(today).getByRole("link", { name: "Open Shakshuka" }).getAttribute("href")).toBe("/recipe/r1");
    expect(screen.queryByRole("group", { name: "Tue 15" })).toBeNull();
    expect(screen.getByRole("group", { name: "Sun 27" }).getAttribute("data-today")).toBe("false");
  });

  it("marks a meal that does not suit everyone with what it contains, each once and without names", () => {
    const people = [{ userId: "u1", displayName: "Jan", contents: ["fish" as const, "sesame" as const] }, { userId: "u2", displayName: "Anna", contents: ["meat" as const, "fish" as const] }];
    mocks.plan.view = makeView([makeEntry({ unsuitableFor: people }), makeEntry({ id: "e2", date: "2026-12-17", title: "Lentil salad" })]);
    renderPage();
    expect(screen.getByText("Meat, fish, sesame")).toBeTruthy();
    expect(screen.getAllByText("Does not suit everyone")).toHaveLength(1);
    expect(screen.queryByText(/Anna/)).toBeNull();
  });

  it("asks for the days to the end of next week, and for two weeks more each time the end comes near", () => {
    renderPage();
    expect(mocks.range[0]).toEqual({ from: "2026-12-16", to: "2026-12-27" });
    reachEnd();
    expect(mocks.range.at(-1)).toEqual({ from: "2026-12-16", to: "2027-01-10" });
    expect(screen.getByRole("group", { name: "Sun 10" })).toBeTruthy();
  });

  it("draws a line with its dates where a week starts, and calls the first one next week", () => {
    renderPage();
    reachEnd();
    expect(screen.getAllByText(/ – /).map((line) => line.textContent)).toEqual([expect.stringMatching(/^Next week · 21\s–\s27 Dec$/), expect.stringMatching(/^28 Dec – 3 Jan$/), expect.stringMatching(/^4\s–\s10 Jan$/)]);
    expect(screen.getByText(/^Next week/).nextElementSibling).toBe(screen.getByRole("group", { name: "Mon 21" }));
  });

  it("keeps the days on screen while more load, and does not ask again meanwhile", () => {
    mocks.plan.isLoading = true;
    mocks.loadedTo = "2026-12-20";
    renderPage();
    expect(screen.getByRole("group", { name: "Sun 20" })).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Mon 21" })).toBeNull();
    expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
    reachEnd();
    expect(mocks.range.at(-1)).toEqual({ from: "2026-12-16", to: "2026-12-27" });
  });

  it("offers to try again below the days when more could not be loaded", async () => {
    mocks.plan.error = new Error("down");
    mocks.loadedTo = "2026-12-20";
    renderPage();
    expect(screen.getByRole("group", { name: "Sun 20" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(mocks.plan.retry).toHaveBeenCalled();
  });

  it("leads back up to today once its card is out of sight", async () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    renderPage();
    expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
    showToday(false);
    await userEvent.click(screen.getByRole("button", { name: "Today" }));
    expect(scroll).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    expect(document.activeElement).toBe(screen.getByRole("group", { name: "Wed 16, today" }));
    showToday(true);
    expect(screen.queryByRole("button", { name: "Today" })).toBeNull();
    scroll.mockRestore();
  });

  it("starts with the plan's today when the device's date is another", () => {
    // Wednesday 16 on the device, already Monday 21 in the household's zone
    mocks.plan = { ...mocks.plan, view: makeView([], makePlan({ today: "2026-12-21" })) };
    renderPage();
    expect(mocks.range.at(-1)).toEqual({ from: "2026-12-21", to: "2027-01-03" });
    expect(screen.getByRole("group", { name: "Mon 21, today" }).getAttribute("data-today")).toBe("true");
  });

  it("names a shared plan after the household and says in the sheet of a meal who added it", async () => {
    mocks.plan.view = makeView(entries, makePlan({ household: planHousehold }));
    renderPage();
    expect(screen.getByRole("heading", { name: "Home plan" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Shakshuka" }));
    expect((await screen.findByRole("dialog")).textContent).toContain("added by Jan");
  });

  it("switches between the list and the month with one button, and saves the choice with the account", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Show month" }));
    expect(screen.getByRole("button", { name: "Next month" })).toBeTruthy();
    expect(mocks.savePreference).toHaveBeenLastCalledWith({ planView: "month" });
    await userEvent.click(screen.getByRole("button", { name: "Show list" }));
    expect(screen.queryByRole("button", { name: "Next month" })).toBeNull();
    expect(mocks.savePreference).toHaveBeenLastCalledWith({ planView: "week" });
  });

  describe("month", () => {
    beforeEach(() => {
      mocks.user = { id: "u1", planView: "month" };
    });

    it("opens when the account had it last, with today picked", () => {
      renderPage();
      expect(mocks.range[0]).toEqual({ from: "2026-12-01", to: "2026-12-31" });
      expect(screen.getByRole("button", { name: "Show list" })).toBeTruthy();
      expect(screen.getByRole("group", { name: "Wed 16 Dec, today" })).toBeTruthy();
      expect(mocks.savePreference).not.toHaveBeenCalled();
    });

    it("says how many meals a day has, and lists the picked day", async () => {
      renderPage();
      expect(calendarDay(/^Today, .*December 16, 2026.*, 2 meals planned$/)).toBeTruthy();
      await userEvent.click(calendarDay(/December 17, 2026, 1 meal planned$/));
      const day = within(screen.getByRole("group", { name: "Thu 17 Dec" }));
      expect(day.getByText("Leftovers")).toBeTruthy();
      expect(day.getByText("From Sunday")).toBeTruthy();
      expect(day.getByRole("button", { name: "Add recipe for Lunch on Thu 17 Dec" })).toBeTruthy();
    });

    it("goes to the months before and after with the calendar's buttons", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Next month" }));
      expect(mocks.range.at(-1)).toEqual({ from: "2027-01-01", to: "2027-01-31" });
      expect(screen.getByRole("group", { name: "Fri 1 Jan" })).toBeTruthy();
      await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
      await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
      expect(mocks.range.at(-1)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    });

    it("only shows what was planned on a past day: its meals lead to their recipes and nothing can be changed", async () => {
      mocks.plan.view = makeView([makeEntry({ date: "2026-12-10", unsuitableFor: [{ userId: "u1", displayName: "Jan", contents: ["fish"] }] }), makeEntry({ id: "e4", date: "2026-12-10", slotId: "lunch", title: "Leftovers", recipeId: null, recipe: null })]);
      renderPage();
      await userEvent.click(calendarDay(/December 10, 2026, 2 meals planned$/));
      const day = within(screen.getByRole("group", { name: "Thu 10 Dec" }));
      expect(day.getByRole("link", { name: "Shakshuka" }).getAttribute("href")).toBe("/recipe/r1");
      expect(day.getByText("Leftovers")).toBeTruthy();
      expect(day.getByText("Nothing planned")).toBeTruthy();
      expect(day.queryByRole("button")).toBeNull();
      expect(day.queryByText("Fish")).toBeNull();
    });

    it("keeps the calendar while a month loads, with a placeholder for the picked day", () => {
      mocks.plan.isLoading = true;
      mocks.loadedTo = "2026-11-30";
      renderPage();
      expect(screen.getByRole("button", { name: "Next month" })).toBeTruthy();
      expect(screen.getByRole("status", { name: "Loading" })).toBeTruthy();
      expect(screen.queryByRole("group", { name: "Wed 16 Dec, today" })).toBeNull();
      // No number of meals before it is known
      expect(calendarDay(/December 17, 2026$/)).toBeTruthy();
    });

    it("offers to try again when the month could not be loaded", async () => {
      mocks.plan.error = new Error("down");
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(mocks.plan.retry).toHaveBeenCalled();
      expect(screen.getByRole("button", { name: "Next month" })).toBeTruthy();
    });

    it("fills what is left of the month, and nothing in one that is over", async () => {
      renderPage();
      await userEvent.click(screen.getByRole("button", { name: "Fill" }));
      await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Fill empty slots" }));
      expect(mocks.actions.fill).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-31" }, false);
      await userEvent.click(screen.getByRole("button", { name: "Previous month" }));
      await userEvent.click(screen.getByRole("button", { name: "Fill" }));
      expect(within(await screen.findByRole("dialog")).getByText("This month is over. Go to one that is not over yet.")).toBeTruthy();
    });

    it("starts the shopping list with only the picked day", async () => {
      mocks.getMealPlan.mockResolvedValue(makeView(entries));
      renderPage();
      await userEvent.click(calendarDay(/December 17, 2026, 1 meal planned$/));
      await userEvent.click(screen.getByRole("button", { name: "Add to shopping list" }));
      const dialog = await screen.findByRole("dialog");
      expect((within(dialog).getByLabelText("From") as HTMLInputElement).value).toBe("2026-12-17");
      expect((within(dialog).getByLabelText("To") as HTMLInputElement).value).toBe("2026-12-17");
    });
  });

  it("starts the shopping list with the next seven days", async () => {
    mocks.getMealPlan.mockResolvedValue(makeView(entries));
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Add to shopping list" }));
    const dialog = await screen.findByRole("dialog");
    expect((within(dialog).getByLabelText("From") as HTMLInputElement).value).toBe("2026-12-16");
    expect((within(dialog).getByLabelText("To") as HTMLInputElement).value).toBe("2026-12-22");
  });

  it("adds a recipe to an empty slot through the sheet", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Add recipe for Breakfast on Wed 16 Dec" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Breakfast, Wed 16 Dec")).toBeTruthy();
    await userEvent.click(within(dialog).getByRole("radio", { name: "Own text" }));
    await userEvent.type(within(dialog).getByRole("textbox", { name: /Meal/ }), "Pancakes");
    await userEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(mocks.actions.place).toHaveBeenCalledWith({ date: "2026-12-16", slotId: "breakfast" }, { title: "Pancakes" });
  });

  it("picks from the library, and in a household plan shows private recipes last and disabled with a hint", async () => {
    mocks.plan.view = makeView(entries, makePlan({ household: planHousehold }));
    mocks.library = { recipes: [makeOverview({ id: "p", title: "Apple pie", visibility: "private" }), makeOverview({ id: "s", title: "Stew", visibility: "household" })], isLoading: false };
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Add recipe for Breakfast on Wed 16 Dec" }));
    const results = within(await screen.findByRole("list", { name: "Recipes" }));
    const buttons = results.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual([expect.stringContaining("Stew"), expect.stringContaining("Apple pie")]);
    expect(buttons[1].hasAttribute("disabled") || buttons[1].getAttribute("aria-disabled") === "true").toBe(true);
    expect(results.getByText("Private: only you can see it. Set it to Household to plan it here.")).toBeTruthy();
    await userEvent.click(buttons[0]);
    expect(mocks.actions.place).toHaveBeenCalledWith({ date: "2026-12-16", slotId: "breakfast" }, { recipeId: "s" });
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

  it("always offers to fill the days the plan fills ahead, with the rules beside it", async () => {
    renderPage();
    const group = screen.getByRole("group", { name: "Fill the plan" });
    expect(within(group).getByRole("link", { name: "Rules" }).getAttribute("href")).toBe("/meal-plan/rules");
    await userEvent.click(within(group).getByRole("button", { name: "Fill" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Fill empty slots" }));
    expect(mocks.actions.fill).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-22" }, false);
  });

  it("opens the plan's settings with the gear", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Meal plan settings" }).getAttribute("href")).toBe("/meal-plan/settings");
  });

  it("regenerates those days", async () => {
    renderPage();
    await userEvent.click(screen.getByRole("button", { name: "Fill" }));
    await userEvent.click(await screen.findByRole("button", { name: "Regenerate" }));
    expect(mocks.actions.fill).toHaveBeenCalledWith({ from: "2026-12-16", to: "2026-12-22" }, true);
  });
});
