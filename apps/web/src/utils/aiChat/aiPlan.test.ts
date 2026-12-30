import type { ChatMessage } from "./aiChat";
import type { SuggestedMeal, SuggestedPlan } from "./aiPlan";
import { describe, expect, it } from "vitest";
import { makeOverview } from "@/test/recipeFixtures";
import { isChatMessage, isOutdated } from "./aiChat";
import { isAboutPlan, mealsToAdd, nextOption, planInput, recipeOf, swapMeal, toPlanMessage } from "./aiPlan";

const recipe = (id: string) => makeOverview({ id, title: id });
const elsewhere = (id: string) => ({ ...makeOverview({ id, title: id }), server: { key: "abc", name: "Leo" } }) as unknown as SuggestedMeal["options"][number];
const meal = (date: string, options: SuggestedMeal["options"], replaces: SuggestedMeal["replaces"] = null): SuggestedMeal => ({ date, slotId: "s1", options, replaces, chosen: 0 });
const slots = [{ id: "s1", name: "Dinner", key: "dinner" as const, position: 0 }];
const options = { days: 2, slotIds: ["s1"], followRules: true, includeDiscover: true, fromScratch: false };

const asked: ChatMessage = { id: "u1", role: "user", text: "Quick", files: 0, plan: { options, slots } };
const answered = (patch: Partial<SuggestedPlan> = {}): ChatMessage => ({
  id: "a1",
  role: "assistant",
  text: "Here",
  found: [],
  plan: { slots, meals: [meal("2026-12-30", [recipe("a"), recipe("b"), recipe("c")]), meal("2026-12-31", [recipe("b"), elsewhere("a")])], unfilled: 0, ...patch },
});
const planOf = (message: ChatMessage) => (message as { plan: SuggestedPlan }).plan;

describe("aI plan", () => {
  it("swaps to the next option that no other meal shows, and back around", () => {
    let plan = planOf(answered());
    expect(nextOption(plan, plan.meals[0])).toBe(2);
    plan = swapMeal(plan, plan.meals[0]);
    expect(plan.meals.map((shown) => recipeOf(shown).id)).toEqual(["c", "b"]);
    plan = swapMeal(plan, plan.meals[0]);
    expect(recipeOf(plan.meals[0]).id).toBe("a");
    expect(nextOption({ meals: [meal("2026-12-30", [recipe("a")])] }, meal("2026-12-30", [recipe("a")]))).toBeNull();
  });

  it("asks with the options, and to change something also with the meals as shown", () => {
    expect(planInput([asked])).toEqual({ ...options, messages: [{ role: "user", text: "Quick" }], current: [] });
    const plan = planOf(answered());
    const shown = answered({ meals: [plan.meals[0], { ...plan.meals[1], chosen: 1 }] });
    const talk: ChatMessage[] = [{ id: "u0", role: "user", text: "Hello", files: 0 }, asked, shown, { id: "u2", role: "user", text: "No soup", files: 0 }];
    expect(planInput(talk)).toEqual({
      ...options,
      messages: [{ role: "user", text: "Quick" }, { role: "assistant", text: "Here" }, { role: "user", text: "No soup" }],
      current: [{ date: "2026-12-30", slotId: "s1", recipeId: "a" }, { date: "2026-12-31", slotId: "s1", recipeId: "a", serverKey: "abc" }],
    });
    expect(planInput(talk.slice(0, 1))).toBeNull();
  });

  it("still has something to swap for a meal that stays when others change", () => {
    const { meals } = planOf(answered());
    const shown = answered({ meals: [{ ...meals[0], chosen: 2 }, meals[1]] });
    const answer = { text: "Changed", meals: [meal("2026-12-30", [recipe("c")]), meal("2026-12-31", [recipe("d")])], unfilled: 0 };
    const plan = planOf(toPlanMessage(answer, [asked, shown, { id: "u2", role: "user", text: "No b", files: 0 }]));
    expect(plan.meals.map((shownMeal) => recipeOf(shownMeal).id)).toEqual(["c", "d"]);
    expect(plan.meals.map((shownMeal) => shownMeal.options.length)).toEqual([3, 1]);
    expect(planOf(toPlanMessage(answer, [asked, shown, asked])).meals[0].options).toHaveLength(1);
  });

  it("is about the meals until they are in the plan, and only the last card counts", () => {
    expect(isAboutPlan([asked, answered()])).toBe(true);
    expect(isAboutPlan([asked, answered({ isAdded: true })])).toBe(false);
    expect(isAboutPlan([asked])).toBe(false);
    expect(isOutdated([asked, answered(), { ...answered(), id: "a2" }], "a1")).toBe(true);
    expect(isOutdated([asked, answered(), { ...answered(), id: "a2" }], "a2")).toBe(false);
  });

  it("adds what is shown, with what it replaces", () => {
    const plan = planOf(answered({ meals: [meal("2026-12-30", [elsewhere("a")], { entryId: "e1", title: "Pho" })] }));
    expect(mealsToAdd(plan)).toEqual({ meals: [{ date: "2026-12-30", slotId: "s1", recipeId: "a", serverKey: "abc", replaces: { entryId: "e1", title: "Pho" } }] });
  });

  it("keeps the slots of the plan with the answer, and drops broken stored messages", () => {
    const message = toPlanMessage({ text: "Here", meals: [{ date: "2026-12-30", slotId: "s1", options: [recipe("a")], replaces: null }], unfilled: 1 }, [asked]);
    expect(message.plan).toMatchObject({ slots, unfilled: 1, meals: [{ chosen: 0 }] });
    expect(isChatMessage(message)).toBe(true);
    expect(isChatMessage(asked)).toBe(true);
    expect(isChatMessage({ ...message, plan: { slots, meals: [{ options: [], chosen: 0 }] } })).toBe(false);
    expect(isChatMessage({ ...asked, plan: {} })).toBe(false);
  });
});
