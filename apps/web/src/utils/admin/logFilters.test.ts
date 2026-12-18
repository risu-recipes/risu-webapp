import { describe, expect, it } from "vitest";
import { DEFAULT_LOG_FILTERS, logFilterQuery } from "./logFilters";

const now = new Date("2027-01-12T12:00:00.000Z");

describe("logFilterQuery", () => {
  it("asks for the last 24 hours by default", () => {
    expect(logFilterQuery(DEFAULT_LOG_FILTERS, now)).toEqual({ from: "2027-01-11T12:00:00.000Z" });
  });

  it("leaves out what is set to all", () => {
    expect(logFilterQuery({ ...DEFAULT_LOG_FILTERS, range: "all" }, now)).toEqual({});
  });

  it("passes the level, area, trimmed search and range", () => {
    expect(logFilterQuery({ search: "  signed in ", minLevel: "warn", area: "auth", range: "hour" }, now)).toEqual({
      minLevel: "warn",
      area: "auth",
      q: "signed in",
      from: "2027-01-12T11:00:00.000Z",
    });
    expect(logFilterQuery({ ...DEFAULT_LOG_FILTERS, range: "week" }, now).from).toBe("2027-01-05T12:00:00.000Z");
  });

  it("ignores a search of spaces only", () => {
    expect(logFilterQuery({ ...DEFAULT_LOG_FILTERS, search: "   ", range: "all" }, now)).toEqual({});
  });
});
