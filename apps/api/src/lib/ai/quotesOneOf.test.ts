import { describe, expect, it } from "bun:test";
import { quotesOneOf } from "./quotesOneOf";

describe("quotesOneOf", () => {
  it("finds a part of a long text, a whole short one and an encoded file", () => {
    expect(quotesOneOf(["For my birthday on Sunday I want a cake"], "Invalid input: 'my birthday on Sunday I wa...'")).toBe(true);
    expect(quotesOneOf(["Leek soup"], "Invalid input: 'Leek soup'")).toBe(true);
    expect(quotesOneOf([], `Bad picture ${"iVBORw0K".repeat(10)}`)).toBe(true);
  });

  it("leaves other messages alone", () => {
    const texts = ["Hi", "", "What can I cook with the model railway club?"];
    expect(quotesOneOf(texts, "High demand")).toBe(false);
    expect(quotesOneOf(texts, "The model `llama-4-maverick-17b-128e-instruct` does not exist")).toBe(false);
    expect(quotesOneOf(texts, "")).toBe(false);
  });
});
