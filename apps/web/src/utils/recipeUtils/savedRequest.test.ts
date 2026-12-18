import { describe, expect, it } from "vitest";
import { askedRecently } from "./savedRequest";

const now = Date.parse("2026-12-16T12:00:00Z");

describe("askedRecently", () => {
  it("is false when the viewer never asked", () => {
    expect(askedRecently(null, now)).toBe(false);
  });

  it("is true within a week of the request", () => {
    expect(askedRecently("2026-12-10T12:00:01Z", now)).toBe(true);
  });

  it("is false a week or more after the request", () => {
    expect(askedRecently("2026-12-09T12:00:00Z", now)).toBe(false);
  });
});
