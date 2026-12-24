import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addEntry,
  addRangeToList,
  createRule,
  deleteEntry,
  deleteRule,
  disableCalendarFeed,
  fillPlan,
  getCalendarFeed,
  getMatches,
  getMealPlan,
  getSuggestions,
  listRules,
  patchEntry,
  previewRule,
  renewCalendarFeed,
  replaceRule,
  rerollEntry,
  saveFillDays,
  saveShowPastDays,
  saveSlots,
  saveUseUpIngredients,
} from "./mealPlan";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));

vi.mock("./client", () => ({ request: mocks.request }));

describe("meal plan api", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.request.mockResolvedValue({});
  });

  it("reads the plan of a range", async () => {
    await getMealPlan("2026-12-14", "2026-12-20");
    expect(mocks.request).toHaveBeenCalledWith("/meal-plan", { query: { from: "2026-12-14", to: "2026-12-20" } });
  });

  it("saves the slots with the version they were edited from", async () => {
    await saveSlots([{ id: "s1", name: "Lunch" }, { name: "Snack" }], 4);
    expect(mocks.request).toHaveBeenCalledWith("/meal-plan/slots", { method: "PUT", body: { slots: [{ id: "s1", name: "Lunch" }, { name: "Snack" }], baseVersion: 4 } });
  });

  it("patches one setting at a time", async () => {
    await saveFillDays(5);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/settings", { method: "PATCH", body: { fillDays: 5 } });
    await saveShowPastDays(true);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/settings", { method: "PATCH", body: { showPastDays: true } });
    await saveUseUpIngredients(true);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/settings", { method: "PATCH", body: { useUpIngredients: true } });
  });

  it("reads the recipes that use up what the days before a date buy", async () => {
    await getSuggestions("2026-12-25");
    expect(mocks.request).toHaveBeenCalledWith("/meal-plan/suggestions", { query: { date: "2026-12-25" } });
  });

  it("reads the recipes that fit a slot", async () => {
    await getMatches({ date: "2026-12-25", slotId: "s1", limit: 5 });
    expect(mocks.request).toHaveBeenCalledWith("/meal-plan/matches", { query: { date: "2026-12-25", slotId: "s1", limit: 5 } });
  });

  it("lists, creates, replaces, deletes and previews rules", async () => {
    mocks.request.mockResolvedValueOnce({ rules: [{ id: "r1" }] });
    expect(await listRules()).toEqual([{ id: "r1" }]);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/rules");
    const input = { name: "Any", slotIds: ["s1"], weekdays: [1] } as never;
    await createRule(input);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/rules", { method: "POST", body: input });
    await replaceRule("a/b", input);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/rules/a%2Fb", { method: "PUT", body: input });
    await deleteRule("a/b");
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/rules/a%2Fb", { method: "DELETE" });
    const signal = new AbortController().signal;
    await previewRule({ slotIds: ["s1"] } as never, signal);
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/rules/preview", { method: "POST", body: { slotIds: ["s1"] }, signal });
  });

  it("adds, moves, clears and re-rolls entries", async () => {
    await addEntry({ date: "2026-12-16", slotId: "s1", recipeId: "r1" });
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/entries", { method: "POST", body: { date: "2026-12-16", slotId: "s1", recipeId: "r1" } });
    await patchEntry("e/1", { servings: 2 });
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/entries/e%2F1", { method: "PATCH", body: { servings: 2 } });
    await deleteEntry("e/1");
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/entries/e%2F1", { method: "DELETE" });
    await rerollEntry("e/1");
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/entries/e%2F1/reroll", { method: "POST" });
  });

  it("fills a range or the default days, and adds a range to the shopping list", async () => {
    await fillPlan({ from: "2026-12-14", to: "2026-12-20", regenerate: true });
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/fill", { method: "POST", body: { from: "2026-12-14", to: "2026-12-20", regenerate: true } });
    await fillPlan();
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/fill", { method: "POST", body: {} });
    await addRangeToList({ from: "2026-12-14", to: "2026-12-20", servings: [] });
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/shopping-list", { method: "POST", body: { from: "2026-12-14", to: "2026-12-20", servings: [] } });
  });

  it("reads, renews and switches off the calendar feed", async () => {
    await getCalendarFeed();
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/calendar-feed");
    await renewCalendarFeed();
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/calendar-feed", { method: "POST" });
    await disableCalendarFeed();
    expect(mocks.request).toHaveBeenLastCalledWith("/meal-plan/calendar-feed", { method: "DELETE" });
  });
});
