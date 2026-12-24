import { describe, expect, it } from "vitest";
import { formatLogTime, LOG_LEVEL_COLOR, logFieldText } from "./logEntries";

describe("logFieldText", () => {
  it("keeps strings as they are, with their lines", () => {
    expect(logFieldText("Error: boom\n  at x")).toBe("Error: boom\n  at x");
  });

  it("writes anything else as JSON", () => {
    expect(logFieldText(404)).toBe("404");
    expect(logFieldText(true)).toBe("true");
    expect(logFieldText({ name: "Error" })).toBe("{\n  \"name\": \"Error\"\n}");
  });
});

describe("formatLogTime", () => {
  it("shows the time with seconds for today", () => {
    const now = new Date(2027, 0, 12, 18, 0, 0);
    expect(formatLogTime(new Date(2027, 0, 12, 9, 5, 7).toISOString(), now)).toMatch(/^09:05:07$/);
  });

  it("adds the date for an older entry", () => {
    const now = new Date(2027, 0, 12, 18, 0, 0);
    const text = formatLogTime(new Date(2027, 0, 10, 9, 5, 7).toISOString(), now);
    expect(text).toContain("10 Jan");
    expect(text).toContain("09:05:07");
  });
});

describe("lOG_LEVEL_COLOR", () => {
  it("gets louder with the level", () => {
    expect(LOG_LEVEL_COLOR).toEqual({ debug: "default", info: "accent", warn: "warning", error: "danger" });
  });
});
