import { afterEach, describe, expect, it, vi } from "vitest";
import { browserTimeZone, timeZoneOptions } from "./timeZones";

describe("browserTimeZone", () => {
  it("is a zone name the options know", () => {
    expect(timeZoneOptions()).toContain(browserTimeZone());
  });
});

describe("timeZoneOptions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists the zones of the browser", () => {
    expect(timeZoneOptions()).toContain("Europe/Berlin");
  });

  it("adds a current zone the browser does not list", () => {
    expect(timeZoneOptions("Mars/Olympus")[0]).toBe("Mars/Olympus");
    expect(timeZoneOptions("Europe/Berlin").filter((zone) => zone === "Europe/Berlin")).toHaveLength(1);
  });

  it("always offers UTC, also when the browser does not list it", () => {
    vi.spyOn(Intl, "supportedValuesOf").mockReturnValue(["Europe/Berlin"]);
    expect(timeZoneOptions()).toEqual(["Europe/Berlin", "UTC"]);
    expect(timeZoneOptions("UTC")).toEqual(["Europe/Berlin", "UTC"]);
  });
});
