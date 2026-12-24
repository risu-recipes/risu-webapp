import { beforeEach, describe, expect, it } from "vitest";
import { forgetLogged, localDay, rememberLogged, wasLoggedRecently, wasLoggedToday } from "./cookedToday";

describe("cookedToday", () => {
  beforeEach(() => localStorage.clear());

  it("names the local day, not the UTC day", () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
    expect(localDay(new Date(2026, 11, 19, 0, 1))).toBe("2026-12-19");
  });

  it("remembers it for the rest of the day, per recipe", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 8));
    expect(wasLoggedToday("r1", new Date(2026, 11, 19, 23, 59))).toBe(true);
    expect(wasLoggedToday("r2", new Date(2026, 11, 19, 9))).toBe(false);
  });

  it("forgets it the next day", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 23, 59));
    expect(wasLoggedToday("r1", new Date(2026, 11, 20, 0, 1))).toBe(false);
  });

  it("forgets it after Undo", () => {
    rememberLogged("r1", "e-r1");
    rememberLogged("r2", "e-r2");
    forgetLogged("r1", "e-r1");
    expect(wasLoggedToday("r1")).toBe(false);
    expect(wasLoggedToday("r2")).toBe(true);
  });

  it("drops entries of earlier days", () => {
    rememberLogged("old", "e-old", new Date(2026, 11, 1));
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19));
    expect(JSON.parse(localStorage.getItem("RecipeCookedToday") ?? "{}")).toEqual({ r1: { eventId: "e-r1", at: new Date(2026, 11, 19).toISOString() } });
  });

  it("knows for an hour that the recipe was just cooked, until Undo", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 18));
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18, 59))).toBe(true);
    expect(wasLoggedRecently("r2", new Date(2026, 11, 19, 18, 59))).toBe(false);
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 19))).toBe(false);
    forgetLogged("r1", "e-r1");
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18, 1))).toBe(false);
  });

  it("keeps the hour over midnight, also when another recipe is cooked", () => {
    rememberLogged("r1", "e-r1", new Date(2026, 11, 19, 23, 50));
    rememberLogged("r2", "e-r2", new Date(2026, 11, 20, 0, 10));
    expect(wasLoggedRecently("r1", new Date(2026, 11, 20, 0, 20))).toBe(true);
    expect(wasLoggedToday("r1", new Date(2026, 11, 20, 0, 20))).toBe(false);
  });

  it("keeps the last one when another entry is taken back", () => {
    rememberLogged("r1", "e2", new Date(2026, 11, 19, 18));
    forgetLogged("r1", "e1");
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18, 30))).toBe(true);
  });

  it("does not call a time ahead of now recent (the clock was wrong when it was marked)", () => {
    rememberLogged("r1", "e1", new Date(2026, 11, 19, 20));
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18))).toBe(false);
  });

  it("ignores the plain dates of earlier versions", () => {
    localStorage.setItem("RecipeCookedToday", JSON.stringify({ r1: "2026-12-19" }));
    expect(wasLoggedToday("r1", new Date(2026, 11, 19, 18))).toBe(false);
    expect(wasLoggedRecently("r1", new Date(2026, 11, 19, 18))).toBe(false);
  });

  it("survives broken storage", () => {
    localStorage.setItem("RecipeCookedToday", "{nope");
    expect(wasLoggedToday("r1")).toBe(false);
    rememberLogged("r1", "e-r1");
    expect(wasLoggedToday("r1")).toBe(true);
  });
});
