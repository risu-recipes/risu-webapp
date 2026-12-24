import { recipeLimits } from "@risu/shared/recipe";
import { describe, expect, it } from "bun:test";
import { readInstructions } from "./instructions";

describe("readInstructions", () => {
  it("stops at the number of groups and steps a recipe may have", () => {
    const sections = Array.from({ length: recipeLimits.groups + 5 }, (_, index) => ({ name: `Part ${index}`, itemListElement: ["Stir"] }));
    expect(readInstructions(sections, new Map())).toHaveLength(recipeLimits.groups);
    expect(readInstructions([Array.from({ length: recipeLimits.stepsPerGroup + 5 }, (_, index) => `Step ${index}`).join("\n"), "One more"], new Map())[0]!.steps).toHaveLength(recipeLimits.stepsPerGroup);
  });

  it("leaves out steps without text", () => {
    expect(readInstructions(["<p></p>", "Stir", { "@type": "HowToStep", "text": "" }], new Map())).toEqual([{ name: "", steps: ["Stir"] }]);
  });

  it("follows references to sections and steps", () => {
    const byId = new Map<string, Record<string, unknown>>([
      ["a", { "@id": "a", "name": "Dough", "itemListElement": [{ "@id": "b" }] }],
      ["b", { "@id": "b", "text": "Knead" }],
    ]);
    expect(readInstructions([{ "@id": "a" }], byId)).toEqual([{ name: "Dough", steps: ["Knead"] }]);
  });
});
