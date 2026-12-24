import { describe, expect, it } from "vitest";
import { formatRelativeTime } from "./formatRelativeTime";

const now = new Date("2026-12-16T12:00:00.000Z");

describe("formatRelativeTime", () => {
  it("says now for the last minute", () => {
    expect(formatRelativeTime("2026-12-16T11:59:40.000Z", now)).toBe("now");
  });

  it("counts minutes, hours and days back", () => {
    expect(formatRelativeTime("2026-12-16T11:55:00.000Z", now)).toBe("5 minutes ago");
    expect(formatRelativeTime("2026-12-16T10:00:00.000Z", now)).toBe("2 hours ago");
    expect(formatRelativeTime("2026-12-15T12:00:00.000Z", now)).toBe("yesterday");
    expect(formatRelativeTime("2026-12-08T12:00:00.000Z", now)).toBe("last week");
  });
});
