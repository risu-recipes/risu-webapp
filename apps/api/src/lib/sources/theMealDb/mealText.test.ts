import { describe, expect, it } from "bun:test";
import { measureOf, stepGroupsOf } from "./mealText";

describe("measureOf", () => {
  it.each([
    ["500g", { amount: 500, unit: "g" }],
    ["200g/7oz", { amount: 200, unit: "g" }],
    ["1 small finely diced", { amount: 1, unit: "", info: "small finely diced" }],
    ["2 tblsp chopped", { amount: 2, unit: "tbsp", info: "chopped" }],
    ["1 1/2 cup", { amount: 1.5, unit: "cup" }],
    ["Bunch", { amount: 1, unit: "bunch" }],
    ["To taste", { amount: 0, unit: "", info: "To taste" }],
    ["Juice of 1", { amount: 0, unit: "", info: "Juice of 1" }],
    ["", { amount: 0, unit: "" }],
  ])("reads %p", (measure, expected) => {
    expect(measureOf(measure)).toEqual(expected);
  });
});

describe("stepGroupsOf", () => {
  const texts = (instructions: string) => stepGroupsOf(instructions).map(({ name, steps }) => [name, ...steps.map(({ text }) => text)]);

  it("takes numbers and bullets off, and leaves empty lines out", () => {
    expect(texts("STEP 1\r\nPeel.\r\n\r\n2. Cut.\r\n3\r\n\u25A2 Fry 1.5 kg.\r\n1.5 kg are enough.")).toEqual([["", "Peel.", "Cut.", "Fry 1.5 kg.", "1.5 kg are enough."]]);
  });

  it("makes groups of headings", () => {
    expect(texts("Cook the rice.\nFor the sauce:\nStir.\nEmpty one:")).toEqual([["", "Cook the rice."], ["For the sauce", "Stir."]]);
  });

  it("cuts one long text at the end of sentences, with different ids", () => {
    const sentence = `${"word ".repeat(30)}end.`.replace("word", "Word");
    const [group] = stepGroupsOf([sentence, sentence, sentence, sentence].join(" "));
    expect(group!.steps.map(({ text }) => text)).toEqual([`${sentence} ${sentence}`, `${sentence} ${sentence}`]);
    expect(group!.steps.map(({ id }) => id)).toEqual(["s1", "s2"]);
  });
});
