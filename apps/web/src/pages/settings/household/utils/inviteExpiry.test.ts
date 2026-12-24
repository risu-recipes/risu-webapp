import { describe, expect, it } from "vitest";
import { daysLeft } from "./inviteExpiry";

const now = new Date("2026-12-01T12:00:00.000Z");

describe("daysLeft", () => {
  it("counts started days", () => {
    expect(daysLeft("2026-12-08T12:00:00.000Z", now)).toBe(7);
    expect(daysLeft("2026-12-08T13:00:00.000Z", now)).toBe(8);
  });

  it("is at least one", () => {
    expect(daysLeft("2026-12-01T12:30:00.000Z", now)).toBe(1);
    expect(daysLeft("2026-11-01T12:00:00.000Z", now)).toBe(1);
  });
});
