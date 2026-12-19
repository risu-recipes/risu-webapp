import { describe, expect, it } from "vitest";
import { i18n } from "../../../i18n/i18n";
import { dayLabel, fullDayLabel, monthLabel, rangeLabel, weekdayShort } from "./planDates";

describe("plan dates", () => {
  it("labels a day", () => {
    expect(dayLabel("2026-12-15")).toBe("Tue 15");
    expect(fullDayLabel("2026-12-16")).toBe("Wed 16 Dec");
    expect(weekdayShort("2026-12-14")).toBe("Mon");
  });

  it("labels a range, naming the first month only when it differs", () => {
    // Intl puts thin spaces around the dash
    expect(rangeLabel("2026-12-14", "2026-12-20")).toBe("14\u2009–\u200920 Dec");
    expect(rangeLabel("2026-12-28", "2027-01-03")).toBe("28 Dec – 3 Jan");
    expect(rangeLabel("2026-11-30", "2026-12-06")).toBe("30 Nov\u2009–\u20096 Dec");
  });

  it("writes a range the German way", async () => {
    await i18n.changeLanguage("de");
    try {
      expect(rangeLabel("2026-12-14", "2026-12-20")).toBe("14.–20. Dez.");
    } finally {
      await i18n.changeLanguage("en");
    }
  });

  it("names the year of a month only when it is not the current one", () => {
    expect(monthLabel("2026-12-16", "2026-12-16")).toBe("December");
    expect(monthLabel("2027-01-01", "2026-12-16")).toBe("January 2027");
  });
});
