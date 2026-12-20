import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { cookedStats, formatCookedDate } from "./cooked";

describe("cookedStats", () => {
  it("counts the entries and finds the latest, whatever their order", () => {
    const events = [{ cookedAt: "2026-11-24T18:00:00Z" }, { cookedAt: "2026-12-01T18:00:00Z" }, { cookedAt: "2026-10-02T18:00:00Z" }];
    expect(cookedStats(events)).toEqual({ count: 3, lastCookedAt: "2026-12-01T18:00:00Z" });
  });

  it("is empty for a recipe nobody cooked", () => {
    expect(cookedStats([])).toEqual({ count: 0, lastCookedAt: null });
  });
});

describe("formatCookedDate", () => {
  const now = new Date("2026-12-16T12:00:00Z");

  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("leaves out this year", () => {
    expect(formatCookedDate(new Date(2026, 10, 24, 12).toISOString(), now)).toBe("24 Nov");
  });

  it("adds the year of an earlier one", () => {
    expect(formatCookedDate(new Date(2025, 10, 24, 12).toISOString(), now)).toBe("24 Nov 2025");
  });

  it("follows the app language", async () => {
    await i18n.changeLanguage("de");
    expect(formatCookedDate(new Date(2026, 10, 24, 12).toISOString(), now)).toBe("24. Nov.");
  });
});
