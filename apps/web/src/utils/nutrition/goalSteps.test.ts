import { goalFill, goalPosition, goalStepKey, isOnGoalFill } from "./goalSteps";

describe("goalStepKey", () => {
  it.each([
    [-20, "loseMore"],
    [-10, "lose"],
    [0, "keep"],
    [10, "gain"],
    [20, "gainMore"],
  ] as const)("names %d%% %s", (goalPercent, key) => {
    expect(goalStepKey(goalPercent)).toBe(key);
  });

  it("counts a value off the steps as keeping the weight", () => {
    expect(goalStepKey(5)).toBe("keep");
  });
});

describe("the goal slider's track", () => {
  it("puts the steps evenly from 20% less to 20% more", () => {
    expect([-20, -10, 0, 10, 20].map(goalPosition)).toEqual([0, 25, 50, 75, 100]);
  });

  it("fills from the middle to the goal, on either side", () => {
    expect(goalFill(0)).toEqual({ start: 50, width: 0 });
    expect(goalFill(-10)).toEqual({ start: 25, width: 25 });
    expect(goalFill(-20)).toEqual({ start: 0, width: 50 });
    expect(goalFill(20)).toEqual({ start: 50, width: 50 });
  });

  it("marks the dots on the fill, the middle one included", () => {
    const filled = (goalPercent: number) => [-20, -10, 0, 10, 20].filter((step) => isOnGoalFill(step, goalPercent));
    expect(filled(0)).toEqual([]);
    expect(filled(-10)).toEqual([-10, 0]);
    expect(filled(-20)).toEqual([-20, -10, 0]);
    expect(filled(10)).toEqual([0, 10]);
    expect(filled(20)).toEqual([0, 10, 20]);
  });
});
