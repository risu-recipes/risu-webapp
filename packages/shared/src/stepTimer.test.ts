import { stepTimers, stepTimerSchema } from "./stepTimer";

describe("stepTimerSchema", () => {
  it.each([
    ["off", "off"],
    [{ seconds: 60 }, { seconds: 60 }],
    [{ seconds: 600, maxSeconds: 900 }, { seconds: 600, maxSeconds: 900 }],
    [{ seconds: 1 }, { seconds: 1 }],
    [{ seconds: 86400 }, { seconds: 86400 }],
  ])("accepts %j", (value, expected) => {
    expect(stepTimerSchema.parse(value)).toEqual(expected);
  });

  it.each([
    ["on"],
    [{ seconds: 0 }],
    [{ seconds: 86401 }],
    [{ seconds: 1.5 }],
    [{ seconds: 600, maxSeconds: 600 }],
    [{ seconds: 600, maxSeconds: 300 }],
    [{ seconds: 600, maxSeconds: 86401 }],
    [{}],
    [null],
  ])("refuses %j", (value) => {
    expect(stepTimerSchema.safeParse(value).success).toBe(false);
  });
});

describe("stepTimers", () => {
  it("finds the times of the text when the step has no timer of its own", () => {
    expect(stepTimers({ text: "Simmer 10–15 minutes, then rest 5 min" })).toEqual([
      { seconds: 600, maxSeconds: 900, source: "text", start: 7, end: 20 },
      { seconds: 300, source: "text", start: 32, end: 37 },
    ]);
  });

  it("gives the step's own time instead, without a place in the text", () => {
    expect(stepTimers({ text: "Simmer 10 minutes", timer: { seconds: 1500 } })).toEqual([{ seconds: 1500, source: "own" }]);
    expect(stepTimers({ text: "Bake", timer: { seconds: 600, maxSeconds: 900 } })).toEqual([{ seconds: 600, maxSeconds: 900, source: "own" }]);
  });

  it("gives none when the timer is off", () => {
    expect(stepTimers({ text: "Simmer 10 minutes", timer: "off" })).toEqual([]);
  });

  it("leaves out times of more than a day, and a range end past a day", () => {
    expect(stepTimers({ text: "Rest 30 hours" })).toEqual([]);
    expect(stepTimers({ text: "Rest 20 to 30 hours" })).toEqual([{ seconds: 72000, source: "text", start: 5, end: 19 }]);
  });
});
