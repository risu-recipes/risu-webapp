import type { AiPlanAnswer } from "@risu/shared/ai";
import { addDays } from "@risu/shared/calendarDate";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError } from "@/api/client";
import { makeOverview } from "@/test/recipeFixtures";
import { renderWithProviders } from "@/test/renderWithProviders";
import { clearChat, planInChat } from "@/utils/aiChat/chatStore";
import { localDay } from "@/utils/dates/localDay";
import { AiChat } from "./aiChat";

const mocks = vi.hoisted(() => ({
  chatWithAi: vi.fn(),
  planWithAi: vi.fn(),
  getMealPlan: vi.fn(),
  listRules: vi.fn(),
  addMeals: vi.fn(),
  undoMeals: vi.fn(),
  toast: Object.assign(vi.fn(), { success: vi.fn(), danger: vi.fn(), close: vi.fn() }),
}));

vi.mock("@/contexts/authContext", () => ({ useAuth: () => ({ user: { id: "u1", units: "original" }, userLoggedIn: true, isLoading: false }) }));
vi.mock("@/api/ai", () => ({
  getAi: vi.fn(async () => ({ available: true, provider: "openai", readsImages: true, readsPdf: true, monthlyLimit: 100, used: 3 })),
  chatWithAi: mocks.chatWithAi,
  planWithAi: mocks.planWithAi,
}));
vi.mock("@/api/mealPlan", () => ({ getMealPlan: mocks.getMealPlan, listRules: mocks.listRules, addMeals: mocks.addMeals, undoMeals: mocks.undoMeals }));
vi.mock("@/api/categories", () => ({ listCategories: vi.fn(async () => []) }));
vi.mock("@heroui/react", async (importOriginal) => ({ ...(await importOriginal<object>()), toast: mocks.toast }));

const slots = [{ id: "s1", name: "Lunch", key: "lunch", position: 0 }, { id: "s2", name: "Dinner", key: "dinner", position: 1 }];
const recipe = (title: string) => makeOverview({ id: title, title, totalTime: 900, owner: { id: "u1", username: "jan", displayName: "Jan" } });
const answer = (patch: Partial<AiPlanAnswer> = {}): AiPlanAnswer => ({
  text: "All quick.",
  meals: [
    { date: "2026-12-16", slotId: "s1", options: [recipe("Omelette"), recipe("Soup")], replaces: null },
    { date: "2026-12-17", slotId: "s2", options: [recipe("Noodles")], replaces: { entryId: "e1", title: "Pho" } },
  ],
  unfilled: 1,
  ...patch,
});

const renderPlanning = async () => {
  act(() => planInChat());
  renderWithProviders(<AiChat />, { route: "/ai-chat", path: "/ai-chat", otherRoutes: { "/meal-plan": "Meal plan" } });
  await screen.findByRole("heading", { name: "Fill the plan" });
};
const click = async (name: string | RegExp) => userEvent.click(await screen.findByRole("button", { name }));
const send = async (text = "") => userEvent.type(await screen.findByRole("textbox", { name: "Message" }), `${text}{Enter}`);

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  window.scrollTo = vi.fn();
  act(() => clearChat());
  mocks.getMealPlan.mockResolvedValue({
    plan: { id: "p", version: 1, household: null, timezone: "UTC", today: "2026-12-16", fillDays: 7, useUpIngredients: false, slots },
    from: "2026-12-16",
    to: "2026-12-30",
    entries: [{ id: "e1", date: "2026-12-17", slotId: "s2" }, { id: "e2", date: "2026-12-28", slotId: "s2" }],
  });
  mocks.listRules.mockResolvedValue([{ id: "r1", diet: "vegan", avoids: [] }]);
  mocks.planWithAi.mockResolvedValue(answer());
  mocks.addMeals.mockResolvedValue({ added: 2, skipped: 0, undoId: "undo" });
  mocks.undoMeals.mockResolvedValue(undefined);
});

describe("filling the plan in the AI chat", () => {
  it("sends the options, with or without a wish, and remembers all but starting from scratch", async () => {
    await renderPlanning();
    expect(screen.getByText("From today, Wed 16")).toBeTruthy();
    await click("Lunch");
    await userEvent.click(screen.getByRole("switch", { name: "Follow my rules" }));
    expect(screen.getByText(/Everyone's own still are/)).toBeTruthy();
    await userEvent.click(screen.getByRole("switch", { name: "Start from scratch" }));
    expect(screen.getByText("Replaces the 1 meal already planned.")).toBeTruthy();
    await send();
    await screen.findByText("Omelette");
    expect(mocks.planWithAi.mock.calls[0][0]).toEqual({ days: 7, slotIds: ["s2"], followRules: false, includeDiscover: true, fromScratch: true, messages: [{ role: "user", text: "" }], current: [] });
    expect(screen.getByText("From scratch · 7 days · 1 meal · Discover")).toBeTruthy();

    act(() => planInChat());
    expect((await screen.findByRole<HTMLInputElement>("switch", { name: "Follow my rules" })).checked).toBe(false);
    expect(screen.getByRole<HTMLInputElement>("switch", { name: "Start from scratch" }).checked).toBe(false);
  });

  it("loads the plan from yesterday on, as it may still be that day where the plan is", async () => {
    await renderPlanning();
    const today = localDay();
    expect(mocks.getMealPlan).toHaveBeenCalledWith(addDays(today, -1), addDays(today, 14));
  });

  it("cannot be sent without a meal, and closes again", async () => {
    await renderPlanning();
    await click("Lunch");
    await click("Dinner");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);
    await click("Close");
    expect(await screen.findByRole("heading", { name: "What are you cooking?" })).toBeTruthy();
    await userEvent.click(screen.getByRole("option", { name: "Plan my week" }));
    expect(await screen.findByRole("heading", { name: "Fill the plan" })).toBeTruthy();
  });

  it("adds the meals as shown after a tap, and undo brings the suggestion back", async () => {
    await renderPlanning();
    await send("Quick");
    expect(await screen.findByText("replaces Pho")).toBeTruthy();
    expect(screen.getByText("Nothing suitable was found for 1 meal.")).toBeTruthy();
    await click("Another recipe instead of Omelette");
    expect(screen.getByText("Soup")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Another recipe instead of Noodles" })).toBeNull();
    expect(mocks.addMeals).not.toHaveBeenCalled();
    await click("Add 2 meals to plan");
    expect(mocks.addMeals).toHaveBeenCalledWith({ meals: [{ date: "2026-12-16", slotId: "s1", recipeId: "Soup", replaces: null }, { date: "2026-12-17", slotId: "s2", recipeId: "Noodles", replaces: { entryId: "e1", title: "Pho" } }] });
    expect(await screen.findByRole("link", { name: "Open meal plan" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Another recipe/ })).toBeNull();

    const [message, { actionProps }] = mocks.toast.success.mock.calls[0];
    expect(message).toBe("Added 2 meals");
    act(() => actionProps.onPress());
    await waitFor(() => expect(mocks.undoMeals).toHaveBeenCalledWith("undo"));
    expect(await screen.findByRole("button", { name: "Add 2 meals to plan" })).toBeTruthy();
  });

  it("changes the suggestion in the talk, and only the last one can be added", async () => {
    await renderPlanning();
    await send("Quick");
    await screen.findByText("Omelette");
    mocks.planWithAi.mockResolvedValueOnce(answer({ text: "Changed.", meals: [{ date: "2026-12-16", slotId: "s1", options: [recipe("Salad")], replaces: null }] }));
    await send("No eggs");
    await screen.findByText("Salad");
    expect(mocks.planWithAi.mock.calls[1][0]).toMatchObject({ days: 7, current: [{ recipeId: "Omelette" }, { recipeId: "Noodles" }] });
    expect(mocks.planWithAi.mock.calls[1][0].messages).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: /to plan$/ })).toHaveLength(1);
    await click("Add 1 meal to plan");
    await screen.findByRole("link", { name: "Open meal plan" });

    mocks.chatWithAi.mockResolvedValue({ text: "Sure.", recipe: null, found: [], actions: [] });
    await send("Thanks");
    await screen.findByText("Sure.");
    expect(mocks.planWithAi).toHaveBeenCalledTimes(2);
  });

  it("says so when the plan changed meanwhile, and brings the options back when asking fails", async () => {
    mocks.planWithAi.mockRejectedValueOnce(new ApiRequestError(409, "plan_nothing_to_fill", "All planned"));
    await renderPlanning();
    await send("Quick");
    expect(await screen.findByText("These meals are all planned already.")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: "Fill the plan" })).toBeTruthy();
    expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message" }).value).toBe("Quick");
    await click("Send");
    mocks.addMeals.mockResolvedValueOnce({ added: 0, skipped: 2, undoId: null });
    await click("Add 2 meals to plan");
    await waitFor(() => expect(mocks.toast.danger).toHaveBeenCalledWith("The plan or the recipes have changed. Ask for new suggestions."));
    expect(screen.queryByRole("link", { name: "Open meal plan" })).toBeNull();
    mocks.addMeals.mockResolvedValueOnce({ added: 1, skipped: 1, undoId: "undo" });
    await click("Add 2 meals to plan");
    await waitFor(() => expect(mocks.toast.success.mock.calls[0][0]).toBe("Added 1 meal. 1 was skipped, as the plan or the recipe changed."));
  });
});
