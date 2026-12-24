import { afterEach, describe, expect, it, vi } from "vitest";
import { browserTimeZone, gmtText, matchesTimeZone, offsetOf, timeZoneLabel, timeZoneOptions } from "./timeZones";

const winter = new Date("2026-12-24T12:00:00Z");
const summer = new Date("2026-07-01T12:00:00Z");

const listed = (...ids: string[]) => vi.spyOn(Intl, "supportedValuesOf").mockReturnValue(ids);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("browserTimeZone", () => {
  it("is a zone the options know", () => {
    const zone = browserTimeZone();
    expect(timeZoneOptions(zone, "en").map(({ id }) => id)).toContain(zone);
  });
});

describe("offsetOf and gmtText", () => {
  it.each([
    ["Europe/Berlin", winter, 60, "GMT+1"],
    ["Europe/Berlin", summer, 120, "GMT+2"],
    ["America/New_York", winter, -300, "GMT-5"],
    ["Asia/Kolkata", winter, 330, "GMT+5:30"],
    ["America/St_Johns", winter, -210, "GMT-3:30"],
    ["Asia/Kathmandu", winter, 345, "GMT+5:45"],
    ["Europe/London", winter, 0, "GMT"],
  ])("%s on %s is %d minutes: %s", (zone, at, minutes, text) => {
    expect(offsetOf(zone, at)).toBe(minutes);
    expect(gmtText(minutes)).toBe(text);
  });

  it("knows nothing about a zone that does not exist", () => {
    expect(offsetOf("Mars/Olympus", winter)).toBeNull();
  });
});

describe("timeZoneLabel", () => {
  it.each([
    ["America/New_York", "New York (GMT-5)"],
    ["Europe/Berlin", "Berlin (GMT+1)"],
    ["Asia/Kolkata", "Kolkata (GMT+5:30)"],
    // The id some browsers still list for it
    ["Asia/Calcutta", "Kolkata (GMT+5:30)"],
    ["Europe/London", "London (GMT)"],
    ["America/Indiana/Knox", "Knox, Indiana (GMT-6)"],
    ["UTC", "UTC"],
    ["Etc/UTC", "UTC"],
    // The sign in these ids is turned around
    ["Etc/GMT+5", "GMT-5"],
    ["Mars/Olympus", "Olympus"],
  ])("shows %s as %s", (zone, label) => {
    expect(timeZoneLabel(zone, "en", winter)).toBe(label);
  });

  it("uses the German names and the difference of the day", () => {
    expect(timeZoneLabel("Europe/Vienna", "de", winter)).toBe("Wien (GMT+1)");
    expect(timeZoneLabel("Europe/Vienna", "de", summer)).toBe("Wien (GMT+2)");
    expect(timeZoneLabel("Europe/Berlin", "de", winter)).toBe("Berlin (GMT+1)");
  });
});

describe("timeZoneOptions", () => {
  const labels = (current?: string, language: "en" | "de" = "en") => timeZoneOptions(current, language, winter).map(({ label }) => label);

  it("lists the zones of the browser, each with a label of its own", () => {
    for (const language of ["en", "de"] as const) {
      const all = labels(undefined, language);
      expect(all).toContain("Berlin (GMT+1)");
      expect(new Set(all).size).toBe(all.length);
    }
  });

  it("sorts by the difference to GMT, then by name in the app language", () => {
    listed("Europe/Zurich", "Asia/Tokyo", "Europe/Vienna", "Europe/Berlin", "America/New_York", "America/St_Johns");
    expect(labels()).toEqual(["New York (GMT-5)", "St. John's (GMT-3:30)", "UTC", "Berlin (GMT+1)", "Vienna (GMT+1)", "Zürich (GMT+1)", "Tokyo (GMT+9)"]);
    expect(labels(undefined, "de").slice(3, 6)).toEqual(["Berlin (GMT+1)", "Wien (GMT+1)", "Zürich (GMT+1)"]);
  });

  it("adds a current zone the browser does not list", () => {
    listed("Europe/Berlin");
    expect(timeZoneOptions("Mars/Olympus", "en", winter).map(({ id }) => id)).toEqual(["Mars/Olympus", "UTC", "Europe/Berlin"]);
  });

  it("always offers UTC once, also when the browser does not list it", () => {
    listed("Europe/Berlin");
    expect(labels()).toEqual(["UTC", "Berlin (GMT+1)"]);
    expect(timeZoneOptions("Etc/UTC", "en", winter).map(({ id }) => id)).toEqual(["Etc/UTC", "Europe/Berlin"]);
  });

  it("shows two ids of one city once, under the current one", () => {
    listed("Asia/Calcutta");
    expect(timeZoneOptions("Asia/Kolkata", "en", winter).map(({ id }) => id)).toEqual(["UTC", "Asia/Kolkata"]);
  });

  it("tells cities of the same name apart by their region", () => {
    listed("Europe/Dublin", "America/Dublin", "Asia/Tokyo");
    expect(labels()).toEqual(["Dublin, America", "Dublin, Europe (GMT)", "UTC", "Tokyo (GMT+9)"]);
    expect(labels(undefined, "de")).toContain("Dublin, Europa (GMT)");
  });
});

describe("matchesTimeZone", () => {
  const find = (typed: string, language: "en" | "de" = "en") => {
    listed("Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "America/New_York", "Asia/Calcutta", "Asia/Tokyo", "Australia/Brisbane", "Asia/Karachi", "Europe/London");
    return timeZoneOptions(undefined, language, winter).filter((zone) => matchesTimeZone(zone, typed)).map(({ label }) => label);
  };

  it.each([
    ["berl", ["Berlin (GMT+1)"]],
    ["york new", ["New York (GMT-5)"]],
    ["zurich", ["Zürich (GMT+1)"]],
    ["ZÜR", ["Zürich (GMT+1)"]],
    ["calcutta", ["Kolkata (GMT+5:30)"]],
    ["asia", ["Karachi (GMT+5)", "Kolkata (GMT+5:30)", "Tokyo (GMT+9)"]],
    ["GMT+1", ["Berlin (GMT+1)", "Vienna (GMT+1)", "Zürich (GMT+1)"]],
    ["gmt +1", ["Berlin (GMT+1)", "Vienna (GMT+1)", "Zürich (GMT+1)"]],
    ["utc+01", ["Berlin (GMT+1)", "Vienna (GMT+1)", "Zürich (GMT+1)"]],
    ["+5", ["Karachi (GMT+5)", "Kolkata (GMT+5:30)"]],
    ["+5:30", ["Kolkata (GMT+5:30)"]],
    ["-5", ["New York (GMT-5)"]],
    ["+0", ["London (GMT)", "UTC"]],
    ["utc", ["UTC"]],
    ["Berlin (GMT+1)", ["Berlin (GMT+1)"]],
    ["atlantis", []],
  ])("finds %s", (typed, expected) => {
    expect(find(typed)).toEqual(expected);
  });

  it("finds a renamed city by its old name", () => {
    listed("Europe/Kyiv", "Asia/Kolkata", "Asia/Ho_Chi_Minh");
    const find = (typed: string) => timeZoneOptions(undefined, "en", winter).filter((zone) => matchesTimeZone(zone, typed)).map(({ id }) => id);
    expect(find("kiev")).toEqual(["Europe/Kyiv"]);
    expect(find("calcutta")).toEqual(["Asia/Kolkata"]);
    expect(find("saigon")).toEqual(["Asia/Ho_Chi_Minh"]);
  });

  it("finds a city by its German and its English name, and the region in German", () => {
    expect(find("wien", "de")).toEqual(["Wien (GMT+1)"]);
    expect(find("vienna", "de")).toEqual(["Wien (GMT+1)"]);
    expect(find("australien", "de")).toEqual(["Brisbane (GMT+10)"]);
  });
});
