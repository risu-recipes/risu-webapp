import { elapsedTimeString } from "./timeUtils";

describe("elapsedTimeString", () => {
  const now = new Date(2026, 5, 15, 12, 0, 0);
  const ago = (ms: number) => elapsedTimeString(new Date(now.getTime() - ms), now);
  const SEC = 1000;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("uses seconds below a minute", () => {
    expect(ago(0)).toBe("0 secs");
    expect(ago(SEC)).toBe("1 sec");
    expect(ago(59 * SEC)).toBe("59 secs");
  });

  it("switches units at the boundaries and pluralizes", () => {
    expect(ago(MIN)).toBe("1 min");
    expect(ago(2 * MIN)).toBe("2 mins");
    expect(ago(HOUR)).toBe("1 hr");
    expect(ago(23 * HOUR)).toBe("23 hrs");
    expect(ago(DAY)).toBe("1 day");
    expect(ago(6 * DAY)).toBe("6 days");
    expect(ago(7 * DAY)).toBe("1 wk");
    expect(ago(29 * DAY)).toBe("4 wks");
    expect(ago(30 * DAY)).toBe("1 mo");
    expect(ago(364 * DAY)).toBe("12 mos");
    expect(ago(365 * DAY)).toBe("1 yr");
    expect(ago(800 * DAY)).toBe("2 yrs");
  });

  it("defaults now to the current time", () => {
    expect(elapsedTimeString(new Date(Date.now() - 2 * HOUR))).toBe("2 hrs");
  });
});
