import type { Candidate, FillRule } from "../../mealPlan/planFill";
import type { PlanSlot } from "./planSlots";
import { describe, expect, it } from "bun:test";
import { checkedPlan } from "./checkedPlan";
import { rulesOfSlot, slotsToFill } from "./planSlots";

const candidate = (id: string, changes: Partial<Candidate> = {}): Candidate => ({ id, totalMinutes: 20, difficulty: 1, categoryIds: new Set(), labelsByUser: new Map(), lastCookedOn: null, contents: new Set(), ...changes });
const [soup, pasta, salad, fish] = [candidate("soup"), candidate("pasta"), candidate("salad"), candidate("fish", { contents: new Set(["fish"]) })];
const options = { followRules: false, includeDiscover: false };
const open = rulesOfSlot({ date: "2027-01-04", slotId: "dinner" }, [], options, ["fish"]);
const slot = (date: string, rules: readonly FillRule[] = open): PlanSlot => ({ date, slotId: "dinner", slotName: "Dinner", replaces: null, rules });
const ids = (plan: ReturnType<typeof checkedPlan>) => plan.map((meal) => meal.options.map(({ id }) => id));
const weekly = { ...open[0], id: "weekly", slotIds: ["dinner"], weekdays: [1, 2, 3, 4, 5, 6, 7], noRepeatDays: 7 };

describe("checkedPlan", () => {
  it("takes the first recipe that fits and keeps the others to swap", () => {
    expect(ids(checkedPlan([{ slot: slot("2027-01-04"), wanted: [fish, soup, pasta, pasta, salad] }], []))).toEqual([["soup", "pasta", "salad"]]);
    expect(checkedPlan([{ slot: slot("2027-01-04"), wanted: [fish] }], [])).toEqual([]);
  });

  it("picks a recipe twice only where nothing else is left, and swaps to none of the other picks", () => {
    const [monday, tuesday] = [slot("2027-01-04"), slot("2027-01-05")];
    expect(ids(checkedPlan([{ slot: monday, wanted: [soup, pasta] }, { slot: tuesday, wanted: [soup, pasta, salad] }], []))).toEqual([["soup"], ["pasta", "salad"]]);
    expect(ids(checkedPlan([{ slot: monday, wanted: [soup] }, { slot: tuesday, wanted: [soup] }], []))).toEqual([["soup"], ["soup"]]);
  });

  it("keeps what stays before it changes other meals, in the order of the slots", () => {
    const [monday, tuesday] = [slot("2027-01-04", [weekly]), slot("2027-01-05", [weekly])];
    expect(ids(checkedPlan([{ slot: monday, wanted: [soup, pasta] }, { slot: tuesday, wanted: [soup], isKept: true }], []))).toEqual([["pasta"], ["soup"]]);
  });

  it("heeds the no-repeat days of a rule, for what is planned and for its own picks", () => {
    const [monday, tuesday] = [slot("2027-01-04", [weekly]), slot("2027-01-05", [weekly])];
    expect(ids(checkedPlan([{ slot: monday, wanted: [soup, pasta] }, { slot: tuesday, wanted: [pasta] }], [{ date: "2027-01-01", recipeId: "soup" }]))).toEqual([["pasta"]]);
  });
});

describe("the slots", () => {
  const plan = { today: "2027-01-04", slots: [{ id: "lunch", name: "Lunch", key: null, position: 0 }, { id: "dinner", name: "Dinner", key: null, position: 1 }] };
  const entries = [{ id: "e1", date: "2027-01-04", slotId: "dinner", title: "Soup" }];

  it("leaves planned meals alone, unless it starts from scratch", () => {
    expect(slotsToFill(plan, entries, { days: 2, slotIds: ["dinner"], fromScratch: false })).toEqual([{ date: "2027-01-05", slotId: "dinner", slotName: "Dinner", replaces: null }]);
    expect(slotsToFill(plan, entries, { days: 1, slotIds: ["dinner", "lunch"], fromScratch: true }).map(({ slotId, replaces }) => [slotId, replaces])).toEqual([["lunch", null], ["dinner", { entryId: "e1", title: "Soup" }]]);
  });

  it("follows the rules of the slot, and is open to what suits everyone without any", () => {
    const at = { date: "2027-01-04", slotId: "dinner" };
    expect(rulesOfSlot(at, [weekly], { followRules: true, includeDiscover: true }, ["fish"])).toEqual([{ ...weekly, includeDiscover: true }]);
    expect(rulesOfSlot({ ...at, slotId: "lunch" }, [weekly], { followRules: true, includeDiscover: false }, ["fish"])).toEqual(open);
    expect(rulesOfSlot(at, [{ ...weekly, matchNothing: true }], { followRules: true, includeDiscover: false }, ["fish"])).toEqual(open);
  });
});
