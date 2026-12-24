import { describe, expect, it } from "vitest";
import { choiceOf, ownMinutesOf, ownTimerOf, timerOfChoice } from "./stepTimerChoice";

describe("step timer choice", () => {
  it("tells what a timer follows", () => {
    expect(choiceOf(undefined)).toBe("text");
    expect(choiceOf("off")).toBe("off");
    expect(choiceOf({ seconds: 60 })).toBe("own");
  });

  it("fills the fields from the own time, else from the text, else leaves them empty", () => {
    expect(ownMinutesOf({ seconds: 600, maxSeconds: 900 }, [])).toEqual({ from: 10, to: 15 });
    expect(ownMinutesOf(undefined, [{ seconds: 90 }])).toEqual({ from: 1.5, to: Number.NaN });
    expect(ownMinutesOf("off", [])).toEqual({ from: Number.NaN, to: Number.NaN });
  });

  it.each([
    [{ from: 25, to: Number.NaN }, { timer: { seconds: 1500 } }],
    [{ from: 10, to: 15 }, { timer: { seconds: 600, maxSeconds: 900 } }],
    [{ from: 0.5, to: Number.NaN }, { timer: { seconds: 30 } }],
    [{ from: Number.NaN, to: 15 }, { error: "fromMissing" }],
    [{ from: 0, to: Number.NaN }, { error: "fromMissing" }],
    [{ from: 15, to: 10 }, { error: "toNotLonger" }],
    [{ from: 15, to: 15 }, { error: "toNotLonger" }],
    [{ from: 1441, to: Number.NaN }, { error: "tooLong" }],
    [{ from: 60, to: 1441 }, { error: "tooLong" }],
    [{ from: 1440, to: Number.NaN }, { timer: { seconds: 86400 } }],
  ])("reads %j as %j", (minutes, expected) => {
    expect(ownTimerOf(minutes)).toEqual(expected);
  });

  it("gives the step's timer for each choice", () => {
    const minutes = { from: 10, to: Number.NaN };
    expect(timerOfChoice("text", minutes)).toEqual({ timer: undefined });
    expect(timerOfChoice("off", minutes)).toEqual({ timer: "off" });
    // Nothing in the text to turn off
    expect(timerOfChoice("off", minutes, false)).toEqual({ timer: undefined });
    expect(timerOfChoice("own", minutes)).toEqual({ timer: { seconds: 600 } });
  });
});
