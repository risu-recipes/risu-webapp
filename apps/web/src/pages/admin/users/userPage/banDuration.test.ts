import { describe, expect, it } from "vitest";
import { banExpiresAt } from "./banDuration";

const now = new Date("2026-12-16T12:00:00.000Z");

describe("banExpiresAt", () => {
  it("ends the ban after the chosen days", () => {
    expect(banExpiresAt("day", now)).toBe("2026-12-17T12:00:00.000Z");
    expect(banExpiresAt("week", now)).toBe("2026-12-23T12:00:00.000Z");
    expect(banExpiresAt("month", now)).toBe("2027-01-15T12:00:00.000Z");
  });

  it("has no end for a permanent ban", () => {
    expect(banExpiresAt("forever", now)).toBeUndefined();
  });
});
