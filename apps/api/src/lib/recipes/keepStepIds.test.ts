import { describe, expect, it } from "bun:test";
import { keepStepIds } from "./keepStepIds";

const current = { stepCategories: [{ name: "", steps: [{ id: "s1", text: "One", ingredientRefs: [] }, { id: "s2", text: "Two", ingredientRefs: [] }] }] };

describe("keepStepIds", () => {
  it("gives steps sent without an id the id of the step at their place, across groups", () => {
    const body = { title: "Bread", stepCategories: [{ steps: [{ text: "One, shorter" }] }, { name: "Bake", steps: [{ text: "Two, shorter" }, { text: "Three" }] }] };
    expect(keepStepIds(body, current)).toEqual({
      title: "Bread",
      stepCategories: [{ steps: [{ id: "s1", text: "One, shorter" }] }, { name: "Bake", steps: [{ id: "s2", text: "Two, shorter" }, { text: "Three" }] }],
    });
  });

  it("leaves ids that are sent alone and does not hand out an id that another step keeps", () => {
    const body = { stepCategories: [{ steps: [{ text: "New first" }, { id: "s1", text: "One" }] }] };
    expect(keepStepIds(body, current)).toEqual({ stepCategories: [{ steps: [{ text: "New first" }, { id: "s1", text: "One" }] }] });
  });

  it("does not hand out an old id that would no longer be valid", () => {
    const old = { stepCategories: [{ name: "", steps: [{ id: "a.b", text: "Old", ingredientRefs: [] }] }] };
    expect(keepStepIds({ stepCategories: [{ steps: [{ text: "New" }] }] }, old)).toEqual({ stepCategories: [{ steps: [{ text: "New" }] }] });
  });

  it("passes on what is not a list of step groups", () => {
    expect(keepStepIds("nope", current)).toBe("nope");
    expect(keepStepIds({ title: "x" }, current)).toEqual({ title: "x" });
    expect(keepStepIds({ stepCategories: [null, { steps: "x" }] }, current)).toEqual({ stepCategories: [null, { steps: "x" }] });
  });
});
