import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMonth } from "./formatDate";

describe("formatDate", () => {
  it("writes day, month and year", () => {
    expect(formatDate(new Date(2027, 0, 12, 12).toISOString())).toBe("12 Jan 2027");
  });

  it("writes only month and year", () => {
    expect(formatMonth(new Date(2026, 2, 3, 12).toISOString())).toBe("Mar 2026");
  });

  it("adds the time", () => {
    expect(formatDateTime(new Date(2027, 0, 12, 12, 30).toISOString())).toMatch(/^12 Jan 2027, \d{2}:30$/);
  });
});
