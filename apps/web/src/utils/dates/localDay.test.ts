import { describe, expect, it } from "vitest";
import { localDay } from "./localDay";

describe("localDay", () => {
  it("is the day on this device, also shortly before and after midnight", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localDay(new Date(2026, 11, 19, 0, 1))).toBe("2026-12-19");
  });
});
