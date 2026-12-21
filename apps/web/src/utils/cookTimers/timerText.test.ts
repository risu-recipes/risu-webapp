import { countdownText, durationParts, elapsedClockText, isMinuteRange, splitAtTimes } from "./timerText";

describe("durationParts", () => {
  it.each([
    [45, { kind: "seconds", value: "45" }],
    [60, { kind: "minutes", value: "1" }],
    [30 * 60, { kind: "minutes", value: "30" }],
    [150, { kind: "minutes", value: "2½" }],
    [90, { kind: "minutes", value: "1½" }],
    [75, { kind: "minutesSeconds", minutes: "1", seconds: "15" }],
    [3600, { kind: "hours", value: "1" }],
    [5400, { kind: "hoursMinutes", hours: "1", minutes: "30" }],
    [7199, { kind: "hours", value: "2" }],
  ])("%i s", (seconds, parts) => {
    expect(durationParts(seconds)).toEqual(parts);
  });
});

describe("clock texts", () => {
  it("count down with seconds rounded up", () => {
    expect(countdownText(590_000)).toBe("09:50");
    expect(countdownText(589_001)).toBe("09:50");
    expect(countdownText(0)).toBe("00:00");
    expect(countdownText(3_723_000)).toBe("1:02:03");
  });

  it("count the time since something as on a stopwatch", () => {
    expect(elapsedClockText(12_400)).toBe("0:12");
    expect(elapsedClockText(843_000)).toBe("14:03");
    expect(elapsedClockText(3_723_000)).toBe("1:02:03");
  });
});

describe("isMinuteRange", () => {
  it("is true for whole minutes under an hour", () => {
    expect(isMinuteRange(600, 900)).toBe(true);
    expect(isMinuteRange(2700, 3600)).toBe(false);
    expect(isMinuteRange(90, 120)).toBe(false);
  });
});

describe("splitAtTimes", () => {
  it("cuts the text around the times", () => {
    expect(splitAtTimes("Simmer 10 min, rest 5 min.", [{ start: 7, end: 13 }, { start: 20, end: 25 }])).toEqual([
      { text: "Simmer ", isTime: false },
      { text: "10 min", isTime: true },
      { text: ", rest ", isTime: false },
      { text: "5 min", isTime: true },
      { text: ".", isTime: false },
    ]);
  });

  it("skips places that do not fit the text", () => {
    expect(splitAtTimes("Bake", [{}, { start: 2, end: 9 }])).toEqual([{ text: "Bake", isTime: false }]);
  });
});
