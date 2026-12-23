import { describe, expect, it } from "vitest";
import { cmOf, feetAndInches, kgOf, poundsOf } from "./bodyUnits";

describe("body units", () => {
  it("turns centimetres into feet and inches and back", () => {
    expect(feetAndInches(180)).toEqual({ feet: 5, inches: 11 });
    expect(feetAndInches(182.9)).toEqual({ feet: 6, inches: 0 });
    expect(cmOf(5, 11)).toBe(180);
    expect(cmOf(6, 0)).toBe(183);
  });

  it("turns kilograms into pounds and back to one decimal", () => {
    expect(poundsOf(78)).toBe(172);
    expect(kgOf(172)).toBe(78);
    expect(kgOf(150)).toBe(68);
    expect(kgOf(151)).toBe(68.5);
  });
});
