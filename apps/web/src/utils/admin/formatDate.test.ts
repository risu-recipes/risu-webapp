import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./formatDate";

describe("formatDate", () => {
  it("writes day, month and year", () => {
    expect(formatDate(new Date(2027, 0, 12, 12).toISOString())).toBe("12 Jan 2027");
  });

  it("adds the time", () => {
    expect(formatDateTime(new Date(2027, 0, 12, 12, 30).toISOString())).toMatch(/^12 Jan 2027, \d{2}:30$/);
  });
});
