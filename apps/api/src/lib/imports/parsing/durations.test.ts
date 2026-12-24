import { describe, expect, it } from "bun:test";
import { parseIsoDuration } from "./durations";

describe("parseIsoDuration", () => {
  it.each([
    ["PT1H30M", 5400],
    ["PT45M", 2700],
    ["PT90S", 90],
    ["P1DT2H", 93_600],
    ["P1W", 604_800],
    ["pt20m", 1200],
    ["PT1,5H", 5400],
  ])("reads %s", (text, seconds) => {
    expect(parseIsoDuration(text)).toBe(seconds);
  });

  it.each([["PT0M"], ["P"], ["PT"], ["1 hour"], [""], [42], [undefined], [null]])("gives nothing for %p", (value) => {
    expect(parseIsoDuration(value)).toBeUndefined();
  });
});
