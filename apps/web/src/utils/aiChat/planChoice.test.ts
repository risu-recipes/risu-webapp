import { beforeEach, describe, expect, it } from "vitest";
import { clearPlanChoice, storedPlanChoice, storePlanChoice, toPlanRequest } from "./planChoice";

const slots = ["s1", "s2"].map((id, position) => ({ id, name: id, key: null, position }));

describe("plan choice", () => {
  beforeEach(() => clearPlanChoice());

  it("starts with everything on, for as many days as the plan fills", () => {
    expect(toPlanRequest(storedPlanChoice(), false, { slots, fillDays: 21 })).toEqual({
      options: { days: 14, slotIds: ["s1", "s2"], followRules: true, includeDiscover: true, fromScratch: false },
      slots,
    });
  });

  it("remembers the options, and ignores what it cannot read", () => {
    storePlanChoice({ days: 3, leftOutSlotIds: ["s1"], followRules: false, includeDiscover: false });
    expect(toPlanRequest(storedPlanChoice(), true, { slots, fillDays: 7 }).options).toEqual({ days: 3, slotIds: ["s2"], followRules: false, includeDiscover: false, fromScratch: true });
    localStorage.setItem("risu.aiPlanOptions", JSON.stringify({ days: 99, leftOutSlotIds: "s1" }));
    expect(storedPlanChoice()).toEqual({ days: null, leftOutSlotIds: [], followRules: true, includeDiscover: true });
  });
});
