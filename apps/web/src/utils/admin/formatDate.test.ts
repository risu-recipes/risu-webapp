import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime } from "./formatDate";

describe("formatDate", () => {
  it("writes day, month and year", () => {
    expect(formatDate("2027-01-12T12:00:00.000Z")).toBe("12 Jan 2027");
  });

  it("adds the time", () => {
    expect(formatDateTime("2027-01-12T12:30:00.000Z")).toMatch(/^12 Jan 2027, \d{2}:30$/);
  });
});
